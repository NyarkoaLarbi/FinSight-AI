import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUp, Trash2 } from 'lucide-react';
import type { ChatMessage } from '../types/finance.ts';

interface AiAnalystPageProps {
  token: string;
  prefilledPrompt: string | null;
  onConsumePrefill: () => void;
  activeContextLabel: string;
}

const SUGGESTED_INQUIRIES = [
  'Summarise SterlingBridge Retail Group operating margin performance and cost drivers.',
  'Which UK branches exceeded 100% budget utilisation and what is the GBP variance?',
  'Detail all critical severity anomalies and prioritise immediate financial controls.',
  'Compare London Mayfair Flagship against Birmingham Bullring across gross and operating margin.',
];

export function AiAnalystPage({
  token,
  prefilledPrompt,
  onConsumePrefill,
  activeContextLabel,
}: AiAnalystPageProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (prefilledPrompt) {
      setQuestion(prefilledPrompt.slice(0, 1000));
      onConsumePrefill();
    }
  }, [prefilledPrompt, onConsumePrefill]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const trimmedLen = question.trim().length;
  const overLimit = question.length > 1000;
  const canSend = !sending && cooldownSeconds === 0 && trimmedLen >= 1 && !overLimit;

  async function submitQuestion(rawText: string) {
    const trimmed = rawText.trim();
    if (trimmed.length < 1 || trimmed.length > 1000 || sending || cooldownSeconds > 0) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setSending(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          question: trimmed,
          context: activeContextLabel,
        }),
      });

      const data = (await res.json()) as {
        answer?: string;
        error?: string;
        retryAfterSeconds?: number;
      };

      if (res.status === 429) {
        const wait = typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : 60;
        setCooldownSeconds(wait);
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            content: data.error || `Rate limit reached. Cooldown active for ${wait} seconds.`,
            timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
            error: true,
          },
        ]);
        return;
      }

      if (!res.ok || !data.answer) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            content: data.error || 'Unable to retrieve a response from the AI Analyst webhook.',
            timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
            error: true,
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `ast-${Date.now()}`,
          role: 'assistant',
          content: data.answer!,
          timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: 'Network error communicating with the AI Analyst server proxy.',
          timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
          error: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void submitQuestion(question);
  }

  return (
    <div className="max-w-4xl mx-auto flex flex-col min-h-[calc(100vh-11rem)]">
      <header className="border-b border-[#E5E2EE] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#716D7D]">
            Server-Proxied Financial Intelligence · Scope: {activeContextLabel}
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-[#0A0A0C]">
            AI Analyst
          </h1>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => setMessages([])}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#716D7D] hover:text-[#0A0A0C] border border-[#E5E2EE] rounded cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Transcript</span>
          </button>
        )}
      </header>

      {/* Conversation Transcript */}
      <div className="flex-1 py-6 space-y-6">
        {messages.length === 0 ? (
          <div className="space-y-6">
            <p className="text-sm text-[#4B4856] leading-relaxed max-w-2xl">
              Ask questions about SterlingBridge Retail Group P&amp;L, branch budget utilisation,
              margin shifts, or flagged anomalies. Inquiries are routed strictly through the server
              proxy in plain text.
            </p>

            <div>
              <p className="text-xs font-medium text-[#716D7D] mb-3">
                Suggested Financial Inquiries
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SUGGESTED_INQUIRIES.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setQuestion(prompt)}
                    className="p-4 text-left text-xs leading-relaxed text-[#0A0A0C] bg-[#FAF9FC] hover:bg-[#F3EFFC] border border-[#E5E2EE] hover:border-[#6D28D9] rounded transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E2EE] border-y border-[#E5E2EE]">
            {messages.map((m) => (
              <article key={m.id} className="py-5 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span
                    className={
                      m.role === 'user'
                        ? 'text-[#6D28D9] font-semibold'
                        : m.error
                          ? 'text-[#BE123C] font-semibold'
                          : 'text-[#0A0A0C] font-semibold'
                    }
                  >
                    {m.role === 'user' ? 'Financial Inquiry' : m.error ? 'Analyst Notice' : 'FinSight AI Analyst'}
                  </span>
                  <span className="text-[#716D7D]">{m.timestamp}</span>
                </div>
                <div
                  className={`text-sm leading-relaxed whitespace-pre-wrap ${
                    m.error ? 'text-[#BE123C]' : 'text-[#0A0A0C]'
                  }`}
                >
                  {m.content}
                </div>
              </article>
            ))}

            {sending && (
              <div className="py-5 text-xs font-mono text-[#6D28D9]">
                Analysing ledger and composing plain-text response...
              </div>
            )}
          </div>
        )}
      </div>

      {/* Composer */}
      <form onSubmit={handleSubmit} className="border border-[#E5E2EE] bg-white p-4">
        <textarea
          rows={3}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (canSend) void submitQuestion(question);
            }
          }}
          placeholder="Ask about SterlingBridge GBP revenue, branch variances, or anomaly root causes..."
          aria-label="Financial question for AI Analyst"
          className="w-full text-sm text-[#0A0A0C] placeholder:text-[#9C97AD] resize-none focus:outline-none"
        />

        <div className="mt-3 pt-3 border-t border-[#E5E2EE] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
            <span className={overLimit ? 'text-[#BE123C] font-semibold' : 'text-[#716D7D]'}>
              {question.length} / 1,000 chars
            </span>
            {cooldownSeconds > 0 && (
              <span className="text-[#B45309] font-medium">
                Cooldown: {cooldownSeconds}s remaining
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={!canSend}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0A0A0C] hover:bg-[#4C1D95] disabled:opacity-40 rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>{sending ? 'Sending...' : 'Send Inquiry'}</span>
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    </div>
  );
}
