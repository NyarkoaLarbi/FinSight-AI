import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import type { AuthStatusResponse, UserRole } from '../types/finance.ts';

interface AuthScreenProps {
  needsBootstrap: boolean;
  sessionNotice?: string | null;
  onSyncBootstrapState: (needsBootstrap: boolean) => void;
  onAuthenticated: (token: string, role: UserRole, expiresAt: number) => void;
}

export function AuthScreen({
  needsBootstrap,
  sessionNotice,
  onSyncBootstrapState,
  onAuthenticated,
}: AuthScreenProps) {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [role, setRole] = useState<UserRole>('controller');
  const [showPasscode, setShowPasscode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(sessionNotice || null);

  useEffect(() => {
    if (sessionNotice) {
      setInfoNotice(sessionNotice);
    }
  }, [sessionNotice]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  async function syncAuthStatusFromServer(fallbackMessage: string) {
    try {
      const statusRes = await fetch('/api/auth/status', { cache: 'no-store' });
      if (statusRes.ok) {
        const status = (await statusRes.json()) as AuthStatusResponse;
        onSyncBootstrapState(status.needsBootstrap);
        setConfirmPasscode('');
        setError(null);
        setInfoNotice(
          status.needsBootstrap
            ? 'Workspace passcode is not yet set. Create a first-run passcode below.'
            : 'Workspace passcode is already configured on the server. Sign in below.',
        );
        return;
      }
    } catch {
      // Fall back to provided message
    }
    setError(fallbackMessage);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting || cooldownSeconds > 0) return;
    setError(null);
    setInfoNotice(null);

    if (needsBootstrap) {
      if (passcode.length < 8) {
        setError('Workspace passcode must be at least 8 characters.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setError('Passcodes do not match.');
        return;
      }
    } else if (!passcode) {
      setError('Enter your workspace passcode to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = needsBootstrap ? '/api/auth/bootstrap' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ passcode, role }),
      });

      const rawText = await res.text();
      let data: {
        token?: string;
        role?: UserRole;
        expiresAt?: number;
        error?: string;
        code?: string;
        retryAfterSeconds?: number;
      } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        data = {};
      }

      if (res.status === 409) {
        await syncAuthStatusFromServer(
          data.error || 'Authentication mode changed on the server. Please retry.',
        );
        return;
      }

      if (res.status === 429) {
        const wait =
          typeof data.retryAfterSeconds === 'number' && data.retryAfterSeconds > 0
            ? data.retryAfterSeconds
            : 60;
        setCooldownSeconds(wait);
        setError(data.error || `Too many attempts. Try again in ${wait}s.`);
        return;
      }

      if (!res.ok || !data.token || !data.role || !data.expiresAt) {
        setError(data.error || `Authentication failed (HTTP ${res.status}).`);
        return;
      }

      onAuthenticated(data.token, data.role, data.expiresAt);
    } catch {
      setError('Unable to reach the authentication server. Check that the server is running.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      {/* Left Executive Silk Folio */}
      <aside className="bg-[#0A0A0C] text-white px-8 py-10 lg:px-14 lg:py-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#1F1D29]">
        {/* Top Folio Header */}
        <div className="pb-6 border-b border-white/12 flex items-center justify-between gap-4">
          <span className="font-display text-2xl font-semibold tracking-tight text-white">
            FinSight AI
          </span>
          <span className="font-mono text-xs text-[#9C97AD] whitespace-nowrap">
            GBP (£) · UK Ledger
          </span>
        </div>

        {/* Center Editorial Statement */}
        <div className="my-12 lg:my-auto py-4">
          <p className="text-sm font-medium text-[#A78BFA]">
            SterlingBridge Retail Group
          </p>
          <h1 className="mt-4 font-display text-4xl lg:text-[52px] font-semibold leading-[1.08] tracking-tight text-white max-w-lg [text-wrap:balance]">
            Executive financial command centre.
          </h1>
          <p className="mt-6 max-w-xl text-sm lg:text-base leading-relaxed text-[#C9C4D6]">
            Consolidated group P&amp;L oversight, branch capital efficiency analysis, variance
            exception auditing, and natural-language financial inquiry—reported strictly in Great
            British Pounds.
          </p>
        </div>

        {/* Bottom 3-Column Editorial Index */}
        <div className="pt-8 border-t border-white/12 grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div>
            <p className="font-mono text-xs text-[#A78BFA]">01. Reporting Currency</p>
            <p className="mt-2 text-sm font-semibold text-white">Strictly GBP (£)</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#9C97AD]">
              Exact pounds and compact £K / £M ledger views.
            </p>
          </div>
          <div>
            <p className="font-mono text-xs text-[#A78BFA]">02. Proxy Boundary</p>
            <p className="mt-2 text-sm font-semibold text-white">Server-Only Secrets</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#9C97AD]">
              Webhook keys and endpoints never enter the browser.
            </p>
          </div>
          <div>
            <p className="font-mono text-xs text-[#A78BFA]">03. Memory Session</p>
            <p className="mt-2 text-sm font-semibold text-white">8-Hour Signed Token</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#9C97AD]">
              Held strictly in React memory with immediate sign-out revocation.
            </p>
          </div>
        </div>
      </aside>

      {/* Right Pure White Passcode Form */}
      <main className="bg-white px-8 py-12 lg:px-16 flex items-center justify-center">
        <div className="w-full max-w-md">
          <div className="border-b border-[#E5E2EE] pb-6">
            <div className="flex items-center gap-2 text-xs font-mono text-[#6D28D9]">
              {needsBootstrap ? (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>First-Run Workspace Claim</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Protected Financial Workspace</span>
                </>
              )}
            </div>
            <h2 className="mt-3 font-display text-3xl font-semibold text-[#0A0A0C]">
              {needsBootstrap ? 'Claim Workspace Passcode' : 'Sign In to FinSight'}
            </h2>
            <p className="mt-2 text-sm text-[#4B4856] leading-relaxed">
              {needsBootstrap
                ? 'No FINSIGHT_ADMIN_PASSCODE secret is currently set. Claim a one-time workspace passcode below to initialise access.'
                : 'Enter the SterlingBridge workspace passcode and select your session role.'}
            </p>
          </div>

          {infoNotice && (
            <div
              role="status"
              className="mt-5 p-3 text-xs text-[#4C1D95] bg-[#FAF9FC] border border-[#E5E2EE] rounded-md"
            >
              {infoNotice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {/* Role Selector */}
            <div>
              <label className="block text-xs font-medium text-[#4B4856] mb-2">
                Workspace Role
              </label>
              <div className="grid grid-cols-2 gap-2 p-1 bg-[#FAF9FC] border border-[#E5E2EE] rounded-md">
                <button
                  type="button"
                  onClick={() => setRole('controller')}
                  className={`py-2 px-3 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    role === 'controller'
                      ? 'bg-white text-[#0A0A0C] border border-[#E5E2EE]'
                      : 'text-[#716D7D] hover:text-[#0A0A0C]'
                  }`}
                >
                  Financial Controller
                </button>
                <button
                  type="button"
                  onClick={() => setRole('analyst')}
                  className={`py-2 px-3 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    role === 'analyst'
                      ? 'bg-white text-[#0A0A0C] border border-[#E5E2EE]'
                      : 'text-[#716D7D] hover:text-[#0A0A0C]'
                  }`}
                >
                  FP&amp;A Analyst
                </button>
              </div>
            </div>

            {/* Passcode */}
            <div>
              <label htmlFor="workspace-passcode" className="block text-xs font-medium text-[#4B4856] mb-2">
                {needsBootstrap ? 'Create Workspace Passcode (min. 8 characters)' : 'Workspace Passcode'}
              </label>
              <div className="relative">
                <input
                  id="workspace-passcode"
                  type={showPasscode ? 'text' : 'password'}
                  autoComplete={needsBootstrap ? 'new-password' : 'current-password'}
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={needsBootstrap ? 'Minimum 8 characters' : 'Enter workspace passcode'}
                  className="w-full px-3.5 py-2.5 pr-10 text-sm font-mono bg-white border border-[#E5E2EE] rounded-md text-[#0A0A0C] placeholder:text-[#9C97AD] focus:outline-none focus:border-[#6D28D9]"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((v) => !v)}
                  aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#716D7D] hover:text-[#0A0A0C] cursor-pointer"
                >
                  {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {needsBootstrap && (
              <div>
                <label htmlFor="confirm-passcode" className="block text-xs font-medium text-[#4B4856] mb-2">
                  Confirm Passcode
                </label>
                <input
                  id="confirm-passcode"
                  type={showPasscode ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPasscode}
                  onChange={(e) => {
                    setConfirmPasscode(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Re-enter passcode"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#E5E2EE] rounded-md text-[#0A0A0C] placeholder:text-[#9C97AD] focus:outline-none focus:border-[#6D28D9]"
                />
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3 text-xs text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-md"
              >
                {error}
                {cooldownSeconds > 0 && (
                  <span className="block mt-1 font-mono tabular-nums">
                    Retry available in {cooldownSeconds}s
                  </span>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || cooldownSeconds > 0}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#0A0A0C] hover:bg-[#4C1D95] disabled:opacity-50 rounded-md transition-colors cursor-pointer"
            >
              {cooldownSeconds > 0
                ? `Locked (${cooldownSeconds}s)`
                : submitting
                  ? 'Verifying...'
                  : needsBootstrap
                    ? 'Claim Passcode & Enter Workspace'
                    : 'Access Command Centre'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
