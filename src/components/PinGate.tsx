import React, { useCallback, useRef, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Shield,
  ShieldCheck,
  User,
  Zap,
} from 'lucide-react';
import type { AdminProfile } from '../types';
import { ADMIN_CREST_THEMES } from '../data/seed';

interface PinGateProps {
  adminProfile: AdminProfile;
  setupRequired: boolean;
  envManaged: boolean;
  isCheckingAuth: boolean;
  onUnlock: (username: string, passcode: string) => Promise<{ ok: boolean; error?: string }>;
  onSetupPasscode: (
    username: string,
    passcode: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onEnterDemo: () => void;
}

export function PinGate({
  adminProfile,
  setupRequired,
  envManaged,
  isCheckingAuth,
  onUnlock,
  onSetupPasscode,
  onEnterDemo,
}: PinGateProps) {
  const [username, setUsername] = useState('');
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const passcodeInputRef = useRef<HTMLInputElement>(null);

  const crestTheme =
    ADMIN_CREST_THEMES[adminProfile.avatarTheme] ?? ADMIN_CREST_THEMES.violet;

  const initials =
    adminProfile.name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'BZ';

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (submitting || isCheckingAuth) return;

      const trimmedUser = username.trim();
      const trimmedPass = passcode.trim();

      if (!trimmedUser) {
        setError('Please enter your Username.');
        return;
      }
      if (!trimmedPass) {
        setError('Please enter your Passcode.');
        return;
      }

      if (setupRequired) {
        if (trimmedUser.length < 2) {
          setError('Username must be at least 2 characters.');
          return;
        }
        if (trimmedPass.length < 4) {
          setError('Passcode must be at least 4 characters.');
          return;
        }
        setSubmitting(true);
        setError('');
        const res = await onSetupPasscode(trimmedUser, trimmedPass);
        setSubmitting(false);
        if (!res.ok) {
          setError(res.error || 'Unable to set up admin access. Please try again.');
        }
        return;
      }

      setSubmitting(true);
      setError('');
      const res = await onUnlock(trimmedUser, trimmedPass);
      setSubmitting(false);
      if (!res.ok) {
        setError(res.error || 'Invalid Username or Passcode. Please try again.');
        setPasscode('');
        passcodeInputRef.current?.focus();
      }
    },
    [isCheckingAuth, onSetupPasscode, onUnlock, passcode, setupRequired, submitting, username]
  );

  return (
    <div className="relative min-h-screen bg-[#050507] text-white flex items-center justify-center px-4 py-8 sm:px-6 lg:px-8 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-36 left-1/2 -translate-x-1/2 w-[620px] h-[340px] rounded-full blur-[130px] opacity-25"
        style={{ backgroundColor: crestTheme.primary }}
      />

      <div className="relative w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left / Top Editorial Hero & Steps */}
        <section className="lg:col-span-6 space-y-6">
          <div className="flex items-center gap-3.5">
            {!logoError ? (
              <img
                src="/assets/aistudio/file_00000000e7e88211b2f496c11a2456c6_f4cf55ad.png"
                alt="BattleZone Admin Logo"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-14 h-14 rounded-2xl object-cover border bg-[#0B0B10] shrink-0 shadow-[0_0_24px_-6px_rgba(168,85,247,0.45)]"
                style={{ borderColor: crestTheme.border }}
              />
            ) : (
              <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 64 64" className="w-14 h-14" aria-hidden="true">
                  <defs>
                    <linearGradient id="bz-hero-crest" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor={crestTheme.primary} stopOpacity="0.38" />
                      <stop offset="100%" stopColor="#050507" stopOpacity="0.95" />
                    </linearGradient>
                  </defs>
                  <rect
                    x="3"
                    y="3"
                    width="58"
                    height="58"
                    rx="14"
                    fill="url(#bz-hero-crest)"
                    stroke={crestTheme.border}
                    strokeWidth="1.75"
                  />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center font-display italic font-extrabold text-lg tracking-wider text-white select-none">
                  {initials}
                </span>
              </div>
            )}

            <div>
              <p
                className="text-[11px] font-semibold tracking-wider"
                style={{ color: crestTheme.primary }}
              >
                Esports Tournament Console
              </p>
              <h1 className="font-display italic font-extrabold text-2xl sm:text-3xl tracking-wide text-white leading-none mt-0.5">
                BATTLE<span style={{ color: crestTheme.primary }}>ZONE</span>
              </h1>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-display font-extrabold text-3xl sm:text-4xl lg:text-[42px] leading-[1.08] tracking-tight text-white">
              Free Fire Lobbies.
              <span className="block mt-1" style={{ color: crestTheme.primary }}>
                Host matches, sync User Panel.
              </span>
            </h2>
            <p className="text-sm text-[#9C94B8] leading-relaxed max-w-lg">
              Daily Solo, Duo, Squad aur Clash Squad tournaments manage karein, live QR Payment &amp; User Panel content publish karein aur player UPI payouts clear karein.
            </p>
          </div>

          <ol className="space-y-3.5 pt-1">
            <li className="flex items-start gap-3">
              <span
                className="font-mono text-xs font-bold tabular-nums pt-0.5 shrink-0"
                style={{ color: crestTheme.primary }}
              >
                01.
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  Schedule &amp; Launch Lobbies
                </p>
                <p className="text-xs text-[#9C94B8] mt-0.5">
                  Match slots, entry fees aur auto-live timing set karein.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span
                className="font-mono text-xs font-bold tabular-nums pt-0.5 shrink-0"
                style={{ color: crestTheme.primary }}
              >
                02.
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  Live User Panel Control
                </p>
                <p className="text-xs text-[#9C94B8] mt-0.5">
                  QR UPI payments, Customer Support, Policies aur Bug Reports real-time sync karein.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span
                className="font-mono text-xs font-bold tabular-nums pt-0.5 shrink-0"
                style={{ color: crestTheme.primary }}
              >
                03.
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  Verify UTR &amp; Settle Payouts
                </p>
                <p className="text-xs text-[#9C94B8] mt-0.5">
                  12-digit UTR verify karke withdrawals approve aur ledger track karein.
                </p>
              </div>
            </li>
          </ol>
        </section>

        {/* Right / Bottom Access Card */}
        <section className="lg:col-span-6">
          <form
            onSubmit={handleSubmit}
            className="relative bg-[#0B0B10] border border-[#241D35] rounded-2xl p-5 sm:p-7 space-y-5 shadow-[0_24px_80px_-24px_rgba(168,85,247,0.28)] overflow-hidden"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 inset-x-8 h-px"
              style={{
                background: `linear-gradient(90deg, transparent, ${crestTheme.primary}, transparent)`,
              }}
            />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-2xl text-white tracking-tight">
                  {isCheckingAuth
                    ? 'Connecting...'
                    : setupRequired
                      ? 'Admin Access Setup'
                      : 'Admin Sign In'}
                </h3>
                <p className="text-xs text-[#9C94B8] mt-0.5 truncate">
                  {setupRequired
                    ? 'Enter your Admin Username and Passcode to activate your panel.'
                    : `${adminProfile.name} · ${adminProfile.role}`}
                </p>
              </div>

              <div
                className="w-10 h-10 rounded-xl bg-[#141022] border border-[#2F2449] flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                {setupRequired ? (
                  <Lock className="w-4 h-4" style={{ color: crestTheme.primary }} />
                ) : (
                  <Shield className="w-4 h-4" style={{ color: crestTheme.primary }} />
                )}
              </div>
            </div>

            <div className="space-y-3.5">
              {/* Username Input */}
              <div>
                <label
                  htmlFor="admin-username"
                  className="block text-xs font-medium text-[#9C94B8] mb-2"
                >
                  Username
                </label>
                <div className="flex items-center bg-[#050507] border border-[#241D35] focus-within:border-[#A855F7] focus-within:ring-2 focus-within:ring-[#A855F7]/30 rounded-xl overflow-hidden transition-all">
                  <div className="flex items-center gap-1.5 px-3.5 py-3 border-r border-[#241D35] text-xs font-mono text-[#9C94B8] shrink-0">
                    <User
                      className="w-3.5 h-3.5"
                      style={{ color: crestTheme.primary }}
                      aria-hidden="true"
                    />
                    <span>USER</span>
                  </div>
                  <input
                    id="admin-username"
                    type="text"
                    autoComplete="username"
                    maxLength={32}
                    autoFocus
                    disabled={isCheckingAuth || submitting}
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Enter username"
                    className="w-full bg-transparent px-3.5 py-3 text-sm font-mono tracking-wide text-white placeholder:text-[#5A5273] focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Passcode Input */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label
                    htmlFor="admin-passcode"
                    className="text-xs font-medium text-[#9C94B8]"
                  >
                    Passcode
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPasscode((v) => !v)}
                    aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9C94B8] hover:text-white transition-colors cursor-pointer"
                  >
                    {showPasscode ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Hide</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Show</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center bg-[#050507] border border-[#241D35] focus-within:border-[#A855F7] focus-within:ring-2 focus-within:ring-[#A855F7]/30 rounded-xl overflow-hidden transition-all">
                  <div className="flex items-center gap-1.5 px-3.5 py-3 border-r border-[#241D35] text-xs font-mono text-[#9C94B8] shrink-0">
                    <KeyRound
                      className="w-3.5 h-3.5"
                      style={{ color: crestTheme.primary }}
                      aria-hidden="true"
                    />
                    <span>PASS</span>
                  </div>
                  <input
                    ref={passcodeInputRef}
                    id="admin-passcode"
                    type={showPasscode ? 'text' : 'password'}
                    autoComplete={setupRequired ? 'new-password' : 'current-password'}
                    maxLength={32}
                    disabled={isCheckingAuth || submitting}
                    value={passcode}
                    onChange={(e) => {
                      setPasscode(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Enter passcode"
                    className="w-full bg-transparent px-3.5 py-3 text-sm font-mono tracking-wide text-white placeholder:text-[#5A5273] focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              {error ? (
                <p className="text-xs text-[#FB7185]" role="alert">
                  {error}
                </p>
              ) : null}
            </div>

            {/* Primary Submit + Demo ID Button */}
            <div className="space-y-2.5">
              <button
                type="submit"
                disabled={isCheckingAuth || submitting}
                className="w-full flex items-center justify-center gap-2 bg-[#A855F7] hover:bg-[#9333EA] disabled:opacity-60 text-white font-semibold text-sm py-3 px-4 rounded-xl transition-all cursor-pointer shadow-[0_0_24px_-6px_rgba(168,85,247,0.75)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C084FC] whitespace-nowrap"
              >
                <span>{submitting ? 'Verifying...' : 'Enter Admin Panel'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                disabled={isCheckingAuth || submitting}
                onClick={onEnterDemo}
                className="w-full flex items-center justify-center gap-2 bg-[#050507] hover:bg-[#141022] border border-[#241D35] hover:border-[#A855F7]/60 text-xs font-semibold text-[#D8B4FE] hover:text-white py-2.5 px-4 rounded-xl transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <Zap className="w-3.5 h-3.5 text-[#C084FC]" aria-hidden="true" />
                <span>Demo ID</span>
              </button>
            </div>

            <div className="pt-2 flex items-start gap-2 text-[11px] text-[#9C94B8] leading-relaxed">
              <ShieldCheck
                className="w-4 h-4 shrink-0 mt-0.5"
                style={{ color: crestTheme.primary }}
                aria-hidden="true"
              />
              <span>
                {setupRequired
                  ? 'Sign in with your Username & Passcode for live backend sync, or use Demo ID to preview the full Admin Panel.'
                  : envManaged
                    ? 'Server-verified session active (managed via ADMIN_PASSCODE environment secret).'
                    : 'Server-verified admin authentication. Use Demo ID anytime for sandbox preview.'}
              </span>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
