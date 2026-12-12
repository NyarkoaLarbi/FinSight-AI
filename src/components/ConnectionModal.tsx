import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { ConfigStatusResponse } from '../types/finance.ts';
import { formatTimestampUK } from '../utils/formatters.ts';

interface ConnectionModalProps {
  open: boolean;
  onClose: () => void;
  token: string;
  expiresAt: number | null;
}

export function ConnectionModal({ open, onClose, token, expiresAt }: ConnectionModalProps) {
  const [status, setStatus] = useState<ConfigStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError(null);

    fetch('/api/config/status', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to fetch configuration status.');
        return (await res.json()) as ConfigStatusResponse;
      })
      .then((data) => {
        if (active) setStatus(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Status check failed.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, token]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0A0A0C]/45 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Connection and setup status"
    >
      <div
        className="w-full max-w-lg bg-white border border-[#E5E2EE] rounded-lg overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E5E2EE] flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#0A0A0C]">
              Connection &amp; Setup
            </h2>
            <p className="text-xs text-[#716D7D] mt-0.5">
              Server-side webhook readiness flags (secrets remain strictly server-only)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-[#716D7D] hover:text-[#0A0A0C] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="py-8 text-center text-sm text-[#716D7D]">
              Checking server readiness flags...
            </div>
          ) : error ? (
            <div className="p-3 text-xs text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded">
              {error}
            </div>
          ) : status ? (
            <div className="divide-y divide-[#E5E2EE] border-y border-[#E5E2EE]">
              <div className="py-3 flex items-center justify-between text-sm">
                <span className="text-[#4B4856]">Dashboard Webhook (N8N_DASHBOARD_URL)</span>
                <span
                  className={`font-mono text-xs font-medium ${
                    status.dashboardConfigured ? 'text-[#0A0A0C]' : 'text-[#B45309]'
                  }`}
                >
                  {status.dashboardConfigured ? 'Configured (HTTPS)' : 'Not Configured'}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between text-sm">
                <span className="text-[#4B4856]">AI Analyst Webhook (N8N_CHAT_URL)</span>
                <span
                  className={`font-mono text-xs font-medium ${
                    status.chatConfigured ? 'text-[#0A0A0C]' : 'text-[#B45309]'
                  }`}
                >
                  {status.chatConfigured ? 'Configured (HTTPS)' : 'Not Configured'}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between text-sm">
                <span className="text-[#4B4856]">Webhook Auth Header (N8N_API_KEY)</span>
                <span
                  className={`font-mono text-xs font-medium ${
                    status.apiKeyConfigured ? 'text-[#0A0A0C]' : 'text-[#716D7D]'
                  }`}
                >
                  {status.apiKeyConfigured ? 'Present (X-FinSight-Key)' : 'Not Set'}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between text-sm">
                <span className="text-[#4B4856]">Workspace Passcode Source</span>
                <span className="font-mono text-xs text-[#0A0A0C]">
                  {status.passcodeSource === 'env'
                    ? 'Environment Secret'
                    : status.passcodeSource === 'bootstrap'
                      ? 'First-Run Claimed Hash'
                      : 'Unset'}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between text-sm">
                <span className="text-[#4B4856]">Session Role &amp; Expiry</span>
                <span className="font-mono text-xs text-[#0A0A0C]">
                  {status.role === 'controller' ? 'Controller' : 'Analyst'} ·{' '}
                  {expiresAt ? formatTimestampUK(new Date(expiresAt).toISOString()) : '8h TTL'}
                </span>
              </div>
            </div>
          ) : null}

          <div className="mt-5 p-4 bg-[#FAF9FC] border border-[#E5E2EE] rounded text-xs text-[#4B4856] leading-relaxed">
            Configure <code className="font-mono text-[#0A0A0C]">N8N_DASHBOARD_URL</code>,{' '}
            <code className="font-mono text-[#0A0A0C]">N8N_CHAT_URL</code>,{' '}
            <code className="font-mono text-[#0A0A0C]">N8N_API_KEY</code>, and{' '}
            <code className="font-mono text-[#0A0A0C]">FINSIGHT_ADMIN_PASSCODE</code> in the
            platform Secrets panel. Outbound endpoints must use HTTPS and resolve to public hosts.
          </div>
        </div>
      </div>
    </div>
  );
}
