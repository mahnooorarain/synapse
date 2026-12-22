import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  Bot, BrainCircuit, Copy, Database, History, Plus, Send, Sparkles, User,
} from 'lucide-react';
import { useLocation, useSearchParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { DatasetPicker, NoDatasetEmptyState } from '../components/DatasetPicker';
import { EmptyState, Skeleton } from '../components/ui';
import { useDatasets } from '../context/DatasetContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { getErrorMessage } from '../services/api';
import { askAi, askAiStream, fetchAiHistory, fetchConversation } from '../services/insightsService';
import { formatMoney, formatNumber } from '../utils/format';
import '../styles/inner-pages.css';

const FALLBACK_SUGGESTIONS = [
  'What is my total revenue and profit?',
  'Which product generated the highest revenue?',
  'What are the expected sales next month?',
  'Are there any unusual sales patterns or refunds?',
];

/** Adapter so pages work whichever shape the shared toast hook returns. */
function useNotify() {
  const toastApi = useToast();
  return useCallback((message, type = 'success') => {
    try {
      if (typeof toastApi === 'function') toastApi(message, type);
      else if (toastApi?.showToast) toastApi.showToast(message, type);
      else if (typeof toastApi?.toast === 'function') toastApi.toast(message, type);
      else if (typeof toastApi?.[type] === 'function') toastApi[type](message);
      else if (toastApi?.success) toastApi.success(message);
    } catch { /* toast is decorative; never break the flow */ }
  }, [toastApi]);
}

function prettyKey(key) {
  const words = String(key)
    .replace(/Percent$/, '')
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : String(key);
}

function formatEvidenceValue(key, value) {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value !== 'number') return String(value);
  const k = String(key).toLowerCase();
  if (/(revenue|profit|value|amount|sales|price|cost)/.test(k)) return formatMoney(value);
  if (/(percent|rate|margin|mape)/.test(k)) return `${Number(value).toFixed(2).replace(/\.?0+$/, '')}%`;
  return formatNumber(value);
}

/** Flatten scalar evidence fields (one nested level, e.g. overview) for display. */
function evidenceEntries(evidence) {
  if (!evidence || typeof evidence !== 'object') return [];
  const entries = [];
  for (const [key, value] of Object.entries(evidence)) {
    if (entries.length >= 8) break;
    if (value === null || ['number', 'string', 'boolean'].includes(typeof value)) {
      if (key !== 'intent') entries.push([key, value]);
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [subKey, subValue] of Object.entries(value)) {
        if (entries.length >= 8) break;
        if (subValue === null || ['number', 'string', 'boolean'].includes(typeof subValue)) {
          entries.push([subKey, subValue]);
        }
      }
    }
  }
  return entries;
}

function AnswerChart({ chart }) {
  if (!chart || !chart.data?.length || !chart.yKeys?.length) return null;
  const colors = ['#FF6A2B', '#2DD4BF', '#8B98B8', '#F2B24C', '#5B6472', '#3DD6A5'];
  const common = (
    <>
      <CartesianGrid stroke="rgba(35,41,54,0.9)" vertical={false} />
      <XAxis dataKey={chart.xKey} tick={{ fill: '#9AA3B2', fontSize: 12 }} tickLine={{ stroke: '#232936' }} axisLine={{ stroke: '#232936' }} />
      <YAxis tick={{ fill: '#9AA3B2', fontSize: 12 }} tickLine={{ stroke: '#232936' }} axisLine={{ stroke: '#232936' }} />
      <Tooltip contentStyle={{ background: '#181C25', border: '1px solid #232936', borderRadius: 12, color: '#ECEEF2', fontSize: 13 }} cursor={{ fill: 'rgba(255,106,43,0.08)', stroke: 'rgba(255,106,43,0.35)' }} />
      <Legend wrapperStyle={{ color: '#9AA3B2', fontSize: 12 }} />
    </>
  );
  return (
    <div className="mt-3">
      {chart.title && <div className="fw-semibold mb-2">{chart.title}</div>}
      <div style={{ height: 260 }}>
        <ResponsiveContainer width="100%" height="100%">
          {chart.type === 'bar' ? (
            <BarChart data={chart.data}>
              {common}
              {chart.yKeys.map((key, index) => (
                <Bar isAnimationActive={false} key={key} dataKey={key} fill={colors[index % colors.length]} radius={[6, 6, 0, 0]} />
              ))}
            </BarChart>
          ) : chart.type === 'line' ? (
            <LineChart data={chart.data}>
              {common}
              {chart.yKeys.map((key, index) => (
                <Line isAnimationActive={false} key={key} type="monotone" dataKey={key} stroke={colors[index % colors.length]} strokeWidth={2} connectNulls />
              ))}
            </LineChart>
          ) : (
            <AreaChart data={chart.data}>
              {common}
              {chart.yKeys.map((key, index) => (
                <Area isAnimationActive={false} key={key} type="monotone" dataKey={key} stroke={colors[index % colors.length]} strokeWidth={2.5} fill={colors[index % colors.length]} fillOpacity={0.12} />
              ))}
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function EvidencePanel({ message }) {
  const entries = evidenceEntries(message.evidence);
  const isGemini = message.source === 'gemini'
    || (message.sourceLabel || '').toLowerCase().includes('gemini');
  if (!message.sourceLabel && entries.length === 0 && !message.chart) return null;
  return (
    <div className="evidence-panel insights-panel mt-3">
      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
        <span
          className={`status-pill ${isGemini ? 'ok' : 'warn'}`}
          style={isGemini
            ? { color: '#2DD4BF', background: 'rgba(45,212,191,0.08)', border: '1px solid rgba(45,212,191,0.4)' }
            : { color: '#F2B24C', background: 'rgba(242,178,76,0.08)', border: '1px solid rgba(242,178,76,0.4)' }}
        >
          {isGemini ? <Sparkles size={13} className="me-1" /> : <Database size={13} className="me-1" />}
          {isGemini ? 'Gemini' : 'Calculated'}
        </span>
        {message.intent && <span className="chip">Intent: {prettyKey(message.intent)}</span>}
      </div>
      {entries.length > 0 && (
        <>
          <div className="syn-label mb-2">Evidence</div>
          <div className="syn-evidence-grid">
            {entries.map(([key, value]) => (
              <div key={key} className="syn-evidence-row">
                <span className="text-muted-syn">{prettyKey(key)}</span>
                <strong>{formatEvidenceValue(key, value)}</strong>
              </div>
            ))}
          </div>
        </>
      )}
      <AnswerChart chart={message.chart} />
    </div>
  );
}

export default function AiPage() {
  const { canEdit } = useAuth();
  const { datasets, selectedDatasetId } = useDatasets();
  const notify = useNotify();
  const [messages, setMessages] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [suggestions, setSuggestions] = useState(FALLBACK_SUGGESTIONS);
  const [conversationId, setConversationId] = useState(null);
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const prefilledQuestion = location.state?.question || searchParams.get('q') || '';
  const [question, setQuestion] = useState(prefilledQuestion);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  const loadHistory = useCallback(async () => {
    if (!selectedDatasetId) return;
    setHistoryLoading(true);
    try {
      const data = await fetchAiHistory(selectedDatasetId);
      setConversations(data.conversations || []);
      setSuggestions(data.suggestedQuestions?.length ? data.suggestedQuestions : FALLBACK_SUGGESTIONS);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load chat history.'));
    } finally {
      setHistoryLoading(false);
    }
  }, [selectedDatasetId]);

  useEffect(() => {
    setMessages([]);
    setConversationId(null);
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (prefilledQuestion) setQuestion(prefilledQuestion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefilledQuestion]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [messages, loading]);

  async function openConversation(id) {
    setError('');
    try {
      const data = await fetchConversation(id);
      setConversationId(id);
      setMessages(
        (data.messages || []).map((message) => ({
          role: message.role,
          content: message.content,
          chart: message.metadata?.chart ?? null,
          evidence: message.metadata?.evidence ?? null,
          intent: message.metadata?.intent ?? null,
          source: message.metadata?.source ?? null,
          sourceLabel: message.metadata
            ? message.metadata.source === 'gemini'
              ? `Explained by Gemini (${message.metadata.model || 'Gemini'}) from backend-calculated evidence`
              : 'Generated from backend-calculated evidence without AI'
            : null,
        })),
      );
    } catch (err) {
      setError(getErrorMessage(err, 'Could not open this conversation.'));
    }
  }

  async function submit(text) {
    const trimmed = (text ?? question).trim();
    if (!trimmed || !selectedDatasetId || loading) return;
    setError('');
    setQuestion('');
    // Placeholder assistant bubble that streaming tokens append into live.
    const streamId = `stream-${Date.now()}`;
    setMessages((current) => [
      ...current,
      { role: 'user', content: trimmed },
      { id: streamId, role: 'assistant', content: '', streaming: true },
    ]);
    setLoading(true);

    const patchStream = (patch) => setMessages((current) => current.map(
      (message) => (message.id === streamId ? { ...message, ...patch(message) } : message),
    ));
    const finishWith = (data) => {
      if (data.conversationId) setConversationId(data.conversationId);
      if (data.suggestedQuestions?.length) setSuggestions(data.suggestedQuestions);
      patchStream((message) => ({
        streaming: false,
        content: data.answer ?? data.content ?? message.content,
        chart: data.chart ?? message.chart ?? null,
        evidence: data.evidence ?? message.evidence ?? null,
        intent: data.intent ?? message.intent ?? null,
        source: data.source ?? message.source ?? null,
        sourceLabel: data.sourceLabel ?? message.sourceLabel ?? null,
      }));
      loadHistory();
    };

    try {
      const data = await askAiStream(selectedDatasetId, trimmed, conversationId, {
        onMeta: (meta) => patchStream(() => ({
          source: meta?.source ?? null,
          sourceLabel: meta?.sourceLabel
            || (meta?.source === 'gemini'
              ? 'Explained by Gemini from backend-calculated evidence'
              : meta?.source
                ? 'Generated from backend-calculated evidence without AI'
                : null),
          intent: meta?.intent ?? null,
        })),
        onToken: (tokenText) => patchStream((message) => ({
          content: (message.content || '') + tokenText,
        })),
      });
      finishWith(data);
    } catch (streamError) {
      // Honest fallback: streaming failed, retry once with the standard ask.
      try {
        const data = await askAi(selectedDatasetId, trimmed, conversationId);
        notify('Live streaming was unavailable — showing the standard response.', 'info');
        finishWith(data);
      } catch (err) {
        setMessages((current) => current.filter((message) => message.id !== streamId));
        setError(getErrorMessage(
          err?.response ? err : streamError,
          'The AI analyst could not answer. Please try again.',
        ));
      }
    } finally {
      setLoading(false);
    }
  }

  async function copyAnswer(content) {
    try {
      await navigator.clipboard.writeText(content);
      notify('Answer copied to clipboard.');
    } catch {
      notify('Could not copy — your browser blocked clipboard access.', 'error');
    }
  }

  function onKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <AppShell
      title="Ask AI"
    >
      <div className="page-enter syn-inner syn-page-ai">
        <DatasetPicker />
        <NoDatasetEmptyState />
        {error && <div className="alert-syn-error mb-4 d-flex align-items-center flex-wrap gap-2" role="alert"><span>{error}</span><button type="button" className="btn btn-sm btn-ghost-syn ms-3" onClick={() => loadHistory()}>Retry</button></div>}

        {datasets.length > 0 && (
          <div className="row g-4">
            <div className="col-lg-3">
                <div className="card-syn premium-card p-3">
                  <button
                    type="button"
                    className="btn btn-syn w-100 mb-3"
                    onClick={() => { setConversationId(null); setMessages([]); }}
                  >
                    <Plus size={16} className="me-2" />New conversation
                  </button>
                  <div className="syn-label mb-2">
                    <History size={13} className="me-1" />Chat history
                  </div>
                  {historyLoading && (
                    <div className="d-grid gap-2" aria-label="Loading chat history">
                      <Skeleton height={52} />
                      <Skeleton height={52} />
                      <Skeleton height={52} />
                    </div>
                  )}
                  {!historyLoading && conversations.length === 0 && (
                    <p className="text-muted-syn mb-0">No conversations yet.</p>
                  )}
                  <div className="d-grid gap-2">
                    {conversations.map((conversation) => (
                      <button
                        key={conversation.id}
                        type="button"
                        className={`history-item ${conversation.id === conversationId ? 'active' : ''}`}
                        onClick={() => openConversation(conversation.id)}
                        aria-current={conversation.id === conversationId ? 'true' : undefined}
                      >
                        <span className="d-block fw-semibold text-break">{conversation.title}</span>
                        <small className="text-muted-syn">
                          {conversation.updatedAt
                            ? new Date(conversation.updatedAt).toLocaleString()
                            : ''}
                        </small>
                      </button>
                    ))}
                  </div>
                </div>
            </div>

            <div className="col-lg-9">
                <div className="card-syn premium-card insights-panel syn-ai-panel p-3 p-md-4">
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                    <span className="syn-label">Suggestions</span>
                    <span className="status-pill ok">Evidence</span>
                  </div>
                  <div className="d-flex flex-wrap gap-2 mb-3">
                    {suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className="suggestion-chip"
                        disabled={loading || !canEdit}
                        title={!canEdit ? 'Viewer role is read-only' : undefined}
                        onClick={() => submit(suggestion)}
                      >
                        <Sparkles size={13} className="me-1" style={{ color: '#FF6A2B' }} />{suggestion}
                      </button>
                    ))}
                  </div>

                  <div className="chat-thread pe-1">
                    {messages.length === 0 && !loading && (
                      <EmptyState
                        icon={BrainCircuit}
                        title="Ask your data anything"
                        message="Pick a suggested question above, or type your own below. Answers use your dataset's real numbers, with the evidence shown under each reply."
                      />
                    )}
                    {messages.map((message, index) => (
                      <div
                        key={index}
                        className={`d-flex gap-2 mb-3 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}
                      >
                        <span
                          className="icon-chip flex-shrink-0"
                          style={{ width: 34, height: 34, color: message.role === 'user' ? '#9AA3B2' : '#FF6A2B' }}
                          aria-hidden="true"
                        >
                          {message.role === 'user' ? <User size={17} /> : <Bot size={17} />}
                        </span>
                        <div
                          className={`chat-bubble ${message.role === 'user' ? 'user' : 'assistant'}`}
                        >
                          {message.role === 'assistant' ? (
                            <>
                              <div style={{ whiteSpace: 'pre-wrap' }}>{message.content || ''}</div>
                              {message.streaming && !message.content && (
                                <span className="text-muted-syn">Calculating…</span>
                              )}
                              {message.streaming && message.content && (
                                <span aria-hidden="true">▍</span>
                              )}
                              <EvidencePanel message={message} />
                              {!message.streaming && (
                              <div className="mt-2">
                                <button
                                  type="button"
                                  className="btn btn-ghost-syn btn-sm"
                                  onClick={() => copyAnswer(message.content || '')}
                                >
                                  <Copy size={14} className="me-1" />Copy answer
                                </button>
                              </div>
                              )}
                            </>
                          ) : (
                            <div style={{ whiteSpace: 'pre-wrap' }}>{message.content}</div>
                          )}
                        </div>
                      </div>
                    ))}
                    {loading && !messages.some((message) => message.streaming) && (
                      <div className="d-flex gap-2 mb-3" role="status" aria-label="Calculating from your dataset">
                        <span className="icon-chip flex-shrink-0" style={{ width: 34, height: 34, color: '#FF6A2B' }} aria-hidden="true">
                          <Bot size={17} />
                        </span>
                        <div className="chat-bubble assistant d-flex align-items-center gap-2">
                          <span className="typing-dots" aria-hidden="true">
                            <span /><span /><span />
                          </span>
                          <span className="text-muted-syn">Calculating…</span>
                        </div>
                      </div>
                    )}
                    <div ref={bottomRef} />
                  </div>

                  <form
                    className="d-flex gap-2 mt-3 align-items-end"
                    onSubmit={(event) => { event.preventDefault(); submit(); }}
                  >
                    <textarea
                      className="form-control form-control-syn"
                      placeholder={canEdit ? 'Ask about your data…' : 'Viewer role is read-only — asking AI needs an Analyst or Admin account'}
                      disabled={!canEdit}
                      value={question}
                      onChange={(event) => setQuestion(event.target.value)}
                      onKeyDown={onKeyDown}
                      maxLength={1000}
                      rows={2}
                      aria-label="Ask the AI data analyst"
                    />
                    <button
                      type="submit"
                      className="btn btn-syn"
                      disabled={loading || !question.trim() || !canEdit}
                      aria-label="Send question"
                    >
                      <Send size={17} />
                    </button>
                  </form>
                </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
