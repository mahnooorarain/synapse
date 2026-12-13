import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { BrainCircuit, Plus, Send } from 'lucide-react';
import AppShell from '../components/AppShell';
import { chartTooltipStyle, DatasetPicker, NoDatasetEmptyState } from '../components/DatasetPicker';
import { useDatasets } from '../context/DatasetContext';
import { getErrorMessage } from '../services/api';
import { askAi, fetchAiHistory, fetchConversation } from '../services/insightsService';

const FALLBACK_SUGGESTIONS = [
  'What is my total revenue and profit?',
  'Which product generated the highest revenue?',
  'What are the expected sales next month?',
  'Are there any unusual sales patterns or refunds?',
];

function AnswerChart({ chart }) {
  if (!chart || !chart.data?.length) return null;
  const colors = ['#a855f7', '#38bdf8'];
  const common = (
    <>
      <CartesianGrid stroke="rgba(129,140,248,0.15)" />
      <XAxis dataKey={chart.xKey} tick={{ fill: '#9aa6c7', fontSize: 12 }} />
      <YAxis tick={{ fill: '#9aa6c7', fontSize: 12 }} />
      <Tooltip contentStyle={chartTooltipStyle} />
      <Legend />
    </>
  );
  return (
    <div className="mt-3">
      <div className="fw-semibold mb-2">{chart.title}</div>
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

export default function AiPage() {
  const { datasets, selectedDatasetId } = useDatasets();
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
      if (data.suggestedQuestions?.length) setSuggestions(data.suggestedQuestions);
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
      setMessages((current) => [
        ...current,
        { role: 'assistant', content: data.answer, chart: data.chart, sourceLabel: data.sourceLabel },
      ]);
      loadHistory();
    } catch (err) {
      setError(getErrorMessage(err, 'The AI analyst could not answer. Please try again.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell
      title="AI Data Analyst"
      subtitle="Ask questions in plain language. Answers are calculated by the backend from your dataset first — AI only explains the evidence."
    >
      <DatasetPicker />
      <NoDatasetEmptyState />
      {error && <div className="alert-syn-error mb-4" role="alert">{error}</div>}

      {datasets.length > 0 && (
        <div className="row g-4">
          <div className="col-lg-3">
            <div className="card-syn p-3">
              <button
                type="button"
                className="btn btn-syn w-100 mb-3"
                onClick={() => { setConversationId(null); setMessages([]); }}
              >
                <Plus size={16} className="me-2" />New conversation
              </button>
              <div className="fw-semibold mb-2">Chat history</div>
              {historyLoading && <p className="text-muted-syn mb-0">Loading…</p>}
              {!historyLoading && conversations.length === 0 && (
                <p className="text-muted-syn mb-0">No conversations yet for this dataset.</p>
              )}
              <div className="d-grid gap-2">
                {conversations.map((conversation) => (
                  <button
                    key={conversation.id}
                    type="button"
                    className={`btn text-start ${conversation.id === conversationId ? 'btn-syn' : 'btn-ghost-syn'}`}
                    onClick={() => openConversation(conversation.id)}
                  >
                    <span className="d-block text-truncate">{conversation.title}</span>
                    <small className="opacity-75">
                      {new Date(conversation.updatedAt).toLocaleString()}
                    </small>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="col-lg-9">
            <div className="card-syn p-3 p-md-4">
              <div className="d-flex flex-wrap gap-2 mb-3">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="btn btn-ghost-syn btn-sm"
                    disabled={loading}
                    onClick={() => submit(suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>

              <div style={{ maxHeight: 560, overflowY: 'auto' }} className="pe-1">
                {messages.length === 0 && (
                  <div className="text-center py-5">
                    <span className="icon-chip mb-3" style={{ width: 56, height: 56 }}>
                      <BrainCircuit size={28} />
                    </span>
                    <p className="text-muted-syn mb-0">
                      Ask about revenue, products, customers, forecasts, anomalies, or recommendations.
                    </p>
                  </div>
                )}
                {messages.map((message, index) => (
                  <div
                    key={index}
                    className={`d-flex mb-3 ${message.role === 'user' ? 'justify-content-end' : 'justify-content-start'}`}
                  >
                    <div
                      className="p-3"
                      style={{
                        maxWidth: '85%',
                        borderRadius: 16,
                        whiteSpace: 'pre-wrap',
                        background: message.role === 'user'
                          ? 'linear-gradient(120deg, rgba(124,58,237,0.55), rgba(37,99,235,0.45))'
                          : 'rgba(19,29,61,0.75)',
                        border: '1px solid rgba(129,140,248,0.25)',
                      }}
                    >
                      <div>{message.content}</div>
                      {message.role === 'assistant' && <AnswerChart chart={message.chart} />}
                      {message.sourceLabel && (
                        <div className="text-muted-syn mt-2" style={{ fontSize: '0.78rem' }}>
                          {message.sourceLabel}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {loading && (
                  <div className="d-flex align-items-center gap-2 text-muted-syn py-2">
                    <span className="spinner-border spinner-border-sm" role="status" />
                    Calculating from your dataset…
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              <form
                className="d-flex gap-2 mt-3"
                onSubmit={(event) => { event.preventDefault(); submit(); }}
              >
                <input
                  className="form-control form-control-syn"
                  placeholder="Ask about your data… e.g. Which product has the highest profit?"
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  maxLength={1000}
                  aria-label="Ask the AI data analyst"
                />
                <button type="submit" className="btn btn-syn" disabled={loading || !question.trim()}>
                  <Send size={17} />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
