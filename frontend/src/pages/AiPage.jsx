import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  Bot, BrainCircuit, Copy, Database, History, Plus, Send, Sparkles, User,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { chartTooltipStyle, DatasetPicker, NoDatasetEmptyState } from '../components/DatasetPicker';
import { EmptyState, Reveal, Skeleton } from '../components/ui';
import { useDatasets } from '../context/DatasetContext';
import { useToast } from '../hooks/useToast';
import { getErrorMessage } from '../services/api';
import { askAi, fetchAiHistory, fetchConversation } from '../services/insightsService';
import { formatMoney, formatNumber } from '../utils/format';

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
  return String(key)
    .replace(/_/g, ' ')
    .replace(/([A-Z])/g, ' $1')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

function formatEvidenceValue(key, value) {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value !== 'number') return String(value);
  const k = String(key).toLowerCase();
  if (/(revenue|profit|value|amount|sales|price|cost)/.test(k)) return formatMoney(value);
  if (/(percent|rate|margin|mape)/.test(k)) return `${value}%`;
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
  const colors = ['#14B8A6', '#38BDF8', '#F59E0B', '#10B981', '#94A3B8', '#F97316'];
  const common = (
    <>
      <CartesianGrid stroke="rgba(148,163,184,0.14)" vertical={false} />
      <XAxis dataKey={chart.xKey} tick={{ fill: '#94A3B8', fontSize: 12 }} tickLine={{ stroke: 'rgba(148,163,184,0.14)' }} axisLine={{ stroke: 'rgba(148,163,184,0.14)' }} />
      <YAxis tick={{ fill: '#94A3B8', fontSize: 12 }} tickLine={{ stroke: 'rgba(148,163,184,0.14)' }} axisLine={{ stroke: 'rgba(148,163,184,0.14)' }} />
      <Tooltip contentStyle={chartTooltipStyle} />
      <Legend />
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
                <Bar key={key} dataKey={key} fill={colors[index % colors.length]} radius={[6, 6, 0, 0]} />
              ))}
            </BarChart>
          ) : chart.type === 'line' ? (
            <LineChart data={chart.data}>
              {common}
              {chart.yKeys.map((key, index) => (
                <Line key={key} type="monotone" dataKey={key} stroke={colors[index % colors.length]} strokeWidth={2} connectNulls />
              ))}
            </LineChart>
          ) : (
            <AreaChart data={chart.data}>
              {common}
              {chart.yKeys.map((key, index) => (
                <Area key={key} type="monotone" dataKey={key} stroke={colors[index % colors.length]} fill={colors[index % colors.length]} fillOpacity={0.25} />
              ))}
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Client-side typewriter reveal of an already-received answer. Click to show it all. */
function TypewriterText({ text, animate }) {
  const [shown, setShown] = useState(animate ? 0 : text.length);
  const done = shown >= text.length;

  useEffect(() => {
    if (!animate) { setShown(text.length); return undefined; }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setShown(text.length);
      return undefined;
    }
    setShown(0);
    const step = Math.max(2, Math.ceil(text.length / 140));
    const timer = window.setInterval(() => {
      setShown((current) => {
        const next = current + step;
        if (next >= text.length) window.clearInterval(timer);
        return Math.min(next, text.length);
      });
    }, 16);
    return () => window.clearInterval(timer);
  }, [text, animate]);

  return (
    <div
      style={{ whiteSpace: 'pre-wrap', cursor: done ? 'default' : 'pointer' }}
      onClick={() => setShown(text.length)}
      title={done ? undefined : 'Click to show the full answer'}
    >
      {text.slice(0, shown)}
      {!done && <span aria-hidden="true">▍</span>}
    </div>
  );
}

function EvidencePanel({ message }) {
  const entries = evidenceEntries(message.evidence);
  const isGemini = message.source === 'gemini'
    || (message.sourceLabel || '').toLowerCase().includes('gemini');
  if (!message.sourceLabel && entries.length === 0 && !message.chart) return null;
  return (
    <div className="evidence-panel mt-3">
      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
        <span
          className="chip"
          style={isGemini
            ? { color: '#2DD4BF', background: 'rgba(20,184,166,0.12)', border: '1px solid rgba(20,184,166,0.45)' }
            : { color: '#F59E0B', background: 'rgba(245,158,11,0.10)', border: '1px solid rgba(245,158,11,0.45)' }}
        >
          {isGemini ? <Sparkles size={13} className="me-1" /> : <Database size={13} className="me-1" />}
          {isGemini ? 'Explained by Gemini' : 'Calculated fallback (no AI)'}
        </span>
        {message.intent && <span className="chip">Intent: {prettyKey(message.intent)}</span>}
      </div>
      {message.sourceLabel && (
        <p className="text-muted-syn mb-2" style={{ fontSize: '0.8rem' }}>{message.sourceLabel}</p>
      )}
      {entries.length > 0 && (
        <>
          <div className="eyebrow mb-2">Evidence from your dataset</div>
          <div className="d-flex flex-wrap gap-2">
            {entries.map(([key, value]) => (
              <span key={key} className="chip">
                {prettyKey(key)}: <strong>{formatEvidenceValue(key, value)}</strong>
              </span>
            ))}
          </div>
        </>
      )}
      <AnswerChart chart={message.chart} />
    </div>
  );
}

export default function AiPage() {
  const { datasets, selectedDatasetId } = useDatasets();
  const notify = useNotify();
  const [messages, setMessages] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [suggestions, setSuggestions] = useState(FALLBACK_SUGGESTIONS);
  const [conversationId, setConversationId] = useState(null);
  const [question, setQuestion] = useState('');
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
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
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
    setMessages((current) => [...current, { role: 'user', content: trimmed }]);
    setLoading(true);
    try {
      const data = await askAi(selectedDatasetId, trimmed, conversationId);
      setConversationId(data.conversationId);
      if (data.suggestedQuestions?.length) setSuggestions(data.suggestedQuestions);
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          content: data.answer,
          chart: data.chart,
          evidence: data.evidence ?? null,
          intent: data.intent ?? null,
          source: data.source ?? null,
          sourceLabel: data.sourceLabel,
          animate: true,
        },
      ]);
      loadHistory();
    } catch (err) {
      setError(getErrorMessage(err, 'The AI analyst could not answer. Please try again.'));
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
      title="AI Data Analyst"
      subtitle="Ask questions in plain language. Answers are calculated by the backend from your dataset first — AI only explains the evidence."
    >
      <div className="page-enter">
        <DatasetPicker />
        <NoDatasetEmptyState />
        {error && <div className="alert-syn-error mb-4 d-flex align-items-center flex-wrap gap-2" role="alert"><span>{error}</span><button type="button" className="btn btn-sm btn-ghost-syn ms-3" onClick={() => loadHistory()}>Retry</button></div>}

        {datasets.length > 0 && (
          <div className="row g-4">
            <div className="col-lg-3">
              <Reveal>
                <div className="card-syn p-3">
                  <button
                    type="button"
                    className="btn btn-syn w-100 mb-3"
                    onClick={() => { setConversationId(null); setMessages([]); }}
                  >
                    <Plus size={16} className="me-2" />New conversation
                  </button>
                  <div className="eyebrow mb-2">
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
                    <p className="text-muted-syn mb-0">No conversations yet for this dataset.</p>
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
                        <span className="d-block text-truncate fw-semibold">{conversation.title}</span>
                        <small className="text-muted-syn">
                          {conversation.updatedAt
                            ? new Date(conversation.updatedAt).toLocaleString()
                            : ''}
                        </small>
                      </button>
                    ))}
                  </div>
                </div>
              </Reveal>
            </div>

            <div className="col-lg-9">
              <Reveal delay={80}>
                <div className="card-syn p-3 p-md-4">
                  <div className="eyebrow mb-2">Suggested questions</div>
                  <div className="d-flex flex-wrap gap-2 mb-3">
                    {suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className="suggestion-chip"
                        disabled={loading}
                        onClick={() => submit(suggestion)}
                      >
                        <Sparkles size={13} className="me-1" style={{ color: '#14B8A6' }} />{suggestion}
                      </button>
                    ))}
                  </div>

                  <div className="chat-thread pe-1">
                    {messages.length === 0 && !loading && (
                      <EmptyState
                        icon={BrainCircuit}
                        title="Ask your data anything"
                        message="Ask about revenue, products, customers, forecasts, anomalies, or recommendations. Every answer is grounded in backend-calculated evidence from this dataset."
                      />
                    )}
                    {messages.map((message, index) => (
                      <div
                        key={index}
                        className={`d-flex gap-2 mb-3 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}
                      >
                        <span
                          className="icon-chip flex-shrink-0"
                          style={{ width: 34, height: 34, color: message.role === 'user' ? '#38BDF8' : '#14B8A6' }}
                          aria-hidden="true"
                        >
                          {message.role === 'user' ? <User size={17} /> : <Bot size={17} />}
                        </span>
                        <div
                          className={`chat-bubble ${message.role === 'user' ? 'user' : 'assistant'}`}
                        >
                          {message.role === 'assistant' ? (
                            <>
                              <TypewriterText text={message.content || ''} animate={Boolean(message.animate)} />
                              <EvidencePanel message={message} />
                              <div className="mt-2">
                                <button
                                  type="button"
                                  className="btn btn-ghost-syn btn-sm"
                                  onClick={() => copyAnswer(message.content || '')}
                                >
                                  <Copy size={14} className="me-1" />Copy answer
                                </button>
                              </div>
                            </>
                          ) : (
                            <div style={{ whiteSpace: 'pre-wrap' }}>{message.content}</div>
                          )}
                        </div>
                      </div>
                    ))}
                    {loading && (
                      <div className="d-flex gap-2 mb-3" role="status" aria-label="Calculating from your dataset">
                        <span className="icon-chip flex-shrink-0" style={{ width: 34, height: 34, color: '#14B8A6' }} aria-hidden="true">
                          <Bot size={17} />
                        </span>
                        <div className="chat-bubble assistant d-flex align-items-center gap-2">
                          <span className="typing-dots" aria-hidden="true">
                            <span /><span /><span />
                          </span>
                          <span className="text-muted-syn">Calculating from your dataset…</span>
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
                      placeholder="Ask about your data… e.g. Which product has the highest profit? (Enter to send, Shift+Enter for a new line)"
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
                      disabled={loading || !question.trim()}
                      aria-label="Send question"
                    >
                      <Send size={17} />
                    </button>
                  </form>
                </div>
              </Reveal>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
