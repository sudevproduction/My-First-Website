import React, { useState } from 'react';
import { BrandLogo } from '../components/BrandLogo';
import { usePortal } from '../context/PortalContext';
import { PortalUser } from '../types';
import { t } from '../utils/i18n';

const DEMO_ACCOUNTS = [
  { id: 'MDJSKRAO', label: 'MD', name: 'J. Satish K Rao' },
  { id: 'CEOSKT', label: 'CEO', name: 'Sushil Kumar Tiwari' },
  { id: 'HO-01', label: 'HO Team', name: 'Shrikant Dubey' },
  { id: 'PI-05', label: 'Plant Incharge (Kuthuliya)', name: 'Sanjeev & KK Tripathi' },
  { id: 'PO-01', label: 'Pump Operator', name: 'Pump Operator - 01' },
  { id: 'VO-01', label: 'Valve Operator', name: 'Valve Operator - 01' },
];

export const LoginView: React.FC = () => {
  const { state, setLang, loginWithId, authenticateLogin, completeFirstLoginPasswordChange } = usePortal();
  const [empId, setEmpId] = useState('MDJSKRAO');
  const [password, setPassword] = useState('cmr@2026');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingChallenge, setPendingChallenge] = useState<{ token: string; user: PortalUser } | null>(null);
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = empId.trim() || 'MDJSKRAO';
    setSubmitting(true);
    setErrorMsg(null);
    setFeedback(null);
    const result = await authenticateLogin(id, password);
    setSubmitting(false);
    if (!result.ok) {
      setErrorMsg(result.error);
      return;
    }
    if ('requiresPasswordChange' in result && result.requiresPasswordChange) {
      setPendingChallenge({ token: result.challengeToken, user: result.pendingUser });
      setNewPw('');
      setConfirmNewPw('');
      setFeedback('First login detected with default password. Please set a new personal password to continue.');
      return;
    }
    if ('user' in result) {
      setFeedback(`Authenticated ${result.user.username || result.user.id} (${result.user.roleLabel}). Opening dashboard...`);
    }
  };

  const handleFirstPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingChallenge) return;
    setErrorMsg(null);
    if (newPw.trim().length < 6) {
      setErrorMsg('New password must be at least 6 characters.');
      return;
    }
    if (newPw.trim() === 'CMR@XYZ') {
      setErrorMsg('New password cannot be the default password CMR@XYZ.');
      return;
    }
    if (newPw !== confirmNewPw) {
      setErrorMsg('New password and confirmation do not match.');
      return;
    }
    setSubmitting(true);
    const res = await completeFirstLoginPasswordChange(pendingChallenge.token, newPw);
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setPendingChallenge(null);
    setPassword('');
    setNewPw('');
    setConfirmNewPw('');
    setFeedback(`Password updated for ${res.user.username || res.user.id}. Opening dashboard...`);
  };

  return (
    <div className="bg-light-surface text-light-on-surface font-body min-h-screen flex flex-col justify-between">
      {/* Top Utility Bar */}
      <header className="w-full px-6 py-4 flex items-center justify-between max-w-6xl mx-auto">
        <div className="flex items-center gap-3">
          <BrandLogo className="h-9 w-auto object-contain rounded-sm" />
          <div className="hidden sm:block border-l border-light-outline-variant pl-3">
            <p className="font-bold text-xs text-light-primary tracking-wide">
              CMR Infrastructure Pvt. Ltd.
            </p>
            <p className="text-xs text-light-on-surface-variant">{t(state.lang, 'erp-sub')}</p>
          </div>
        </div>

        {/* Language Toggle */}
        <div
          className="inline-flex items-center rounded border border-light-outline-variant bg-light-surface-container-lowest p-0.5"
          role="group"
          aria-label="Language selector"
        >
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-3 py-1.5 rounded-sm font-bold text-xs transition-colors duration-100 ${
              state.lang === 'en'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLang('hi')}
            className={`px-3 py-1.5 rounded-sm font-bold text-xs transition-colors duration-100 ${
              state.lang === 'hi'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            हिंदी
          </button>
        </div>
      </header>

      {/* Centered Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <section className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-8 flex flex-col gap-6">
          <div className="flex flex-col items-center text-center gap-3">
            <BrandLogo className="h-12 w-auto object-contain" />
            <div>
              <h1 className="font-headline text-2xl font-semibold text-light-primary">
                {t(state.lang, 'portal-title')}
              </h1>
              <p className="text-sm text-light-on-surface-variant mt-1">
                {t(state.lang, 'portal-desc')}
              </p>
            </div>
          </div>

          {pendingChallenge ? (
            <form onSubmit={handleFirstPasswordSubmit} className="flex flex-col gap-4">
              <div className="rounded border border-warning bg-warning-container/40 px-4 py-3 text-xs text-light-on-surface">
                <p className="font-bold text-light-primary">First-Login Password Change Required</p>
                <p className="mt-1">
                  Account: <span className="font-mono font-bold">{pendingChallenge.user.username || pendingChallenge.user.id}</span> · {pendingChallenge.user.name} ({pendingChallenge.user.roleLabel})
                </p>
                <p className="mt-1 text-light-on-surface-variant">
                  Default password cannot be reused. Choose a personal password (minimum 6 characters).
                </p>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-bold text-xs text-light-on-surface">New Personal Password</span>
                <div className="relative flex items-center">
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none" aria-hidden="true">
                    lock_reset
                  </span>
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    placeholder="Enter new password (min 6 characters)"
                    autoComplete="new-password"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-11 py-2.5 text-sm text-light-on-surface focus:border-accent focus:ring-2 focus:ring-accent-container focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((s) => !s)}
                    aria-label="Toggle new password visibility"
                    className="absolute right-2.5 p-1 text-light-on-surface-variant hover:text-light-on-surface rounded"
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {showNewPw ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-bold text-xs text-light-on-surface">Confirm New Password</span>
                <div className="relative flex items-center">
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none" aria-hidden="true">
                    verified
                  </span>
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmNewPw}
                    onChange={(e) => setConfirmNewPw(e.target.value)}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-3.5 py-2.5 text-sm text-light-on-surface focus:border-accent focus:ring-2 focus:ring-accent-container focus:outline-none"
                  />
                </div>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingChallenge(null);
                    setErrorMsg(null);
                    setFeedback(null);
                  }}
                  className="px-4 py-2.5 rounded border border-light-outline-variant text-xs font-bold text-light-on-surface hover:bg-light-surface-container-low"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-bold text-sm"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
                  <span>{submitting ? 'Updating...' : 'Set Password & Sign In'}</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              {/* Employee ID */}
              <label className="flex flex-col gap-1.5">
                <span className="font-bold text-xs text-light-on-surface">
                  {t(state.lang, 'emp-id-label')}
                </span>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  >
                    badge
                  </span>
                  <input
                    type="text"
                    required
                    value={empId}
                    onChange={(e) => setEmpId(e.target.value)}
                    placeholder="e.g. MDJSKRAO, CEOSKT, AMIT123, DAAL123, RAVI123"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-3.5 py-2.5 text-sm font-mono text-light-on-surface placeholder:font-body placeholder:text-light-on-surface-variant focus:border-accent focus:ring-2 focus:ring-accent-container focus:outline-none"
                  />
                </div>
              </label>

              {/* Password with Show/Hide */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="emp-password" className="font-bold text-xs text-light-on-surface">
                  {t(state.lang, 'password-label')}
                </label>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  >
                    lock
                  </span>
                  <input
                    id="emp-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-11 py-2.5 text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-accent focus:ring-2 focus:ring-accent-container focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label="Toggle password visibility"
                    className="absolute right-2.5 p-1 text-light-on-surface-variant hover:text-light-on-surface rounded"
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
                <p className="text-[11px] text-light-on-surface-variant">
                  Damehdi staff accounts use initial password <span className="font-mono font-semibold">CMR@XYZ</span> and must set a new password at first login.
                </p>
              </div>

              {/* Remember Me & Forgot Password */}
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded-sm border-light-outline-variant text-light-primary focus:ring-accent"
                  />
                  <span className="text-xs text-light-on-surface">
                    {t(state.lang, 'remember-me')}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setFeedback(
                      'Password reset requests are processed by the MD, CEO, O&M Head, HO Team, or Plant Incharge.'
                    );
                  }}
                  className="font-bold text-xs text-accent hover:underline"
                >
                  {t(state.lang, 'forgot-pw')}
                </button>
              </div>

              {/* Login Button */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 transition-colors duration-100"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  login
                </span>
                <span className="font-bold text-sm">{submitting ? 'Verifying...' : t(state.lang, 'login-btn')}</span>
              </button>
            </form>
          )}

          {/* Quick Role Sign-In Selector */}
          <div className="border-t border-light-outline-variant pt-4">
            <p className="text-xs font-bold text-light-on-surface-variant mb-2">
              Quick Role Access (Demonstration Data)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => {
                    setEmpId(acc.id);
                    loginWithId(acc.id);
                  }}
                  className="text-left px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low hover:border-accent hover:bg-accent-container/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-semibold text-light-primary">
                      {acc.id}
                    </span>
                    <span className="text-[11px] font-bold text-accent">{acc.label}</span>
                  </div>
                  <p className="text-[11px] text-light-on-surface-variant truncate mt-0.5">
                    {acc.name}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded border border-critical bg-critical-container text-on-critical-container px-4 py-3 flex items-start gap-2.5"
            >
              <span className="material-symbols-outlined text-[18px] mt-0.5">error</span>
              <p className="text-xs font-bold">{errorMsg}</p>
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className="rounded border border-accent bg-accent-container text-on-accent-container px-4 py-3 flex items-start gap-2.5"
            >
              <span className="material-symbols-outlined text-[18px] mt-0.5">info</span>
              <p className="text-xs">{feedback}</p>
            </div>
          )}

          {/* Secure Access Notice */}
          <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-3.5 flex items-start gap-2.5">
            <span
              className="material-symbols-outlined text-[18px] text-light-primary mt-0.5"
              aria-hidden="true"
            >
              verified_user
            </span>
            <p className="text-xs text-light-on-surface-variant">
              {t(state.lang, 'secure-notice')}
            </p>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="w-full px-6 py-4 text-center border-t border-light-outline-variant bg-light-surface-container-lowest">
        <p className="text-xs text-light-on-surface-variant">
          © 2026 CMR Infrastructure Pvt. Ltd. · Enterprise Water Supply O&amp;M ERP · Demonstration Data
        </p>
      </footer>
    </div>
  );
};
