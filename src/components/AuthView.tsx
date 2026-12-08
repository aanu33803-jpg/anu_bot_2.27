import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  Sun,
  Terminal,
  User,
} from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError } from '../lib/api';
import { USER_ID_PATTERN } from '../lib/format';
import {
  clearGoogleSession,
  startGoogleSignIn,
  type GoogleAuthTokens,
} from '../lib/googleAuth';
import type { UserSelf } from '../types';
import { CreatorCreditsCard } from './CreatorCreditsCard';
import { MatrixRainCanvas } from './MatrixRainCanvas';

const HACK_BACKDROP_URL = '/assets/aistudio/IMG_0418_f02db0f6.jpeg';
const CYBERKING_LOGO_URL = '/assets/aistudio/IMG_0239_83a4d31c.jpeg';
const REMEMBER_EMAIL_KEY = 'cyberking_remembered_email_v1';

function loadRememberedEmail(): { email: string; remembered: boolean } {
  try {
    const saved = window.localStorage.getItem(REMEMBER_EMAIL_KEY);
    if (saved && saved.trim()) {
      return { email: saved.trim(), remembered: true };
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return { email: '', remembered: false };
}

interface AuthViewProps {
  hasUsers: boolean | null;
  emailDeliveryConfigured?: boolean;
  ownerRecoveryConfigured?: boolean;
  googleAuthEnabled?: boolean;
  notice?: string | null;
  theme: 'light' | 'dark' | 'neon';
  onToggleTheme: () => void;
  onAuthenticated: (token: string, user: UserSelf) => void;
}

function GoogleLogo() {
  return (
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      aria-hidden="true"
      className="w-[18px] h-[18px] shrink-0 block"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
  );
}

function formatCodeInput(raw: string, groups: number): string {
  const clean = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, groups * 4);
  const parts: string[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    parts.push(clean.slice(i, i + 4));
  }
  return parts.join('-');
}

export function AuthView({
  hasUsers,
  emailDeliveryConfigured = false,
  ownerRecoveryConfigured = false,
  googleAuthEnabled = false,
  notice,
  theme,
  onToggleTheme,
  onAuthenticated,
}: AuthViewProps) {
  const initialRemember = loadRememberedEmail();
  const [signupMode, setSignupMode] = useState(hasUsers === false);
  const [userToggledMode, setUserToggledMode] = useState(false);
  const [email, setEmail] = useState(initialRemember.email);
  const [rememberEmail, setRememberEmail] = useState(initialRemember.remembered);
  const [password, setPassword] = useState('');
  const [userId, setUserId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googlePending, setGooglePending] = useState<{
    tokens: GoogleAuthTokens;
    email: string;
    displayName: string;
    userId: string;
  } | null>(null);
  const [error, setError] = useState('');
  const [localNotice, setLocalNotice] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  // Password reset state
  const [resetStep, setResetStep] = useState<null | 'request' | 'confirm'>(null);
  const [resetMode, setResetMode] = useState<'code' | 'recovery_key' | 'owner_passcode'>('code');
  const [resetCode, setResetCode] = useState('');
  const [resetCodeVerified, setResetCodeVerified] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetInfo, setResetInfo] = useState<string | null>(null);

  const isNeon = theme === 'neon';
  const isSignup = userToggledMode ? signupMode : hasUsers === false ? true : signupMode;
  const cleanedUserId = userId.trim().toLowerCase();
  const userIdValid = cleanedUserId.length === 0 || USER_ID_PATTERN.test(cleanedUserId);
  const pendingCleanedUserId = (googlePending?.userId ?? '').trim().toLowerCase();
  const pendingUserIdValid =
    pendingCleanedUserId.length === 0 || USER_ID_PATTERN.test(pendingCleanedUserId);
  const activeNotice = localNotice ?? notice;

  function persistRememberChoice(nextRemember: boolean, nextEmail: string) {
    try {
      if (nextRemember && nextEmail.trim()) {
        window.localStorage.setItem(REMEMBER_EMAIL_KEY, nextEmail.trim());
      } else {
        window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  function switchMode(nextSignup: boolean) {
    if (googlePending) {
      setGooglePending(null);
      void clearGoogleSession();
    }
    setResetStep(null);
    setUserToggledMode(true);
    setSignupMode(nextSignup);
    setError('');
    setLocalNotice(null);
  }

  function openResetFlow(initialStep: 'request' | 'confirm' = 'request') {
    if (googlePending) {
      setGooglePending(null);
      void clearGoogleSession();
    }
    setResetStep(initialStep);
    setResetMode('code');
    setResetCode('');
    setResetCodeVerified(false);
    setNewPassword('');
    setConfirmPassword('');
    setResetInfo(null);
    setError('');
    setLocalNotice(null);
  }

  function backToLogin(successMessage?: string) {
    if (googlePending) {
      setGooglePending(null);
      void clearGoogleSession();
    }
    setResetStep(null);
    setUserToggledMode(true);
    setSignupMode(false);
    setPassword('');
    setResetCode('');
    setResetCodeVerified(false);
    setNewPassword('');
    setConfirmPassword('');
    setResetInfo(null);
    setError('');
    if (successMessage) {
      setLocalNotice(successMessage);
    }
  }

  async function handleGoogleClick() {
    setError('');
    setLocalNotice(null);
    setGoogleBusy(true);
    try {
      const tokens = await startGoogleSignIn();
      const res = await api.googleAuth({
        accessToken: tokens.accessToken,
        firebaseIdToken: tokens.firebaseIdToken,
      });
      if (!res.needsHandle) {
        onAuthenticated(res.token, res.user);
        return;
      }
      setGooglePending({
        tokens,
        email: res.email,
        displayName: res.displayName,
        userId: res.suggestedUserId,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        void clearGoogleSession();
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to complete Google sign-in. Please try again.');
      }
    } finally {
      setGoogleBusy(false);
    }
  }

  async function handleCompleteGoogleSignup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!googlePending) return;
    setError('');

    const cleaned = googlePending.userId.trim().toLowerCase();
    if (!USER_ID_PATTERN.test(cleaned)) {
      setError('User ID: 3–20 lowercase letters, numbers, or underscore.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.googleAuth({
        accessToken: googlePending.tokens.accessToken,
        firebaseIdToken: googlePending.tokens.firebaseIdToken,
        userId: cleaned,
        displayName: googlePending.displayName.trim() || undefined,
      });
      if (!res.needsHandle) {
        setGooglePending(null);
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setGooglePending(null);
        void clearGoogleSession();
        setError('Your Google sign-in session expired. Please sign in with Google again.');
      } else if (err instanceof ApiError || err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to finish account setup. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setLocalNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (isSignup && !USER_ID_PATTERN.test(cleanedUserId)) {
      setError('User ID: 3–20 lowercase letters, numbers, or underscore.');
      return;
    }

    setSubmitting(true);
    try {
      if (!isSignup) {
        const res = await api.login({ email: trimmedEmail, password });
        persistRememberChoice(rememberEmail, trimmedEmail);
        onAuthenticated(res.token, res.user);
      } else {
        const res = await api.signup({
          email: trimmedEmail,
          password,
          userId: cleanedUserId,
          displayName: displayName.trim() || undefined,
        });
        persistRememberChoice(rememberEmail, trimmedEmail);
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      if (err instanceof ApiError || err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to complete request. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestReset(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter the email address for your account.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.requestPasswordReset(trimmedEmail);
      setResetInfo(res.message);
      setResetMode('code');
      setResetCode('');
      setResetCodeVerified(false);
      setResetStep('confirm');
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Unable to submit password reset request.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyCode() {
    setError('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your email address first.');
      return;
    }
    const cleanLen = resetCode.replace(/[^A-Z0-9]/gi, '').length;
    if (cleanLen !== 8) {
      setError('Enter the full 8-character verification code.');
      return;
    }

    setVerifyingCode(true);
    try {
      await api.verifyPasswordResetCode(trimmedEmail, resetCode);
      setResetCodeVerified(true);
    } catch (err) {
      setResetCodeVerified(false);
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Invalid or expired verification code.',
      );
    } finally {
      setVerifyingCode(false);
    }
  }

  async function handleConfirmReset(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your email address.');
      return;
    }
    if (resetMode === 'owner_passcode') {
      if (resetCode.trim().length < 12) {
        setError('Enter the configured server recovery passcode (min 12 characters).');
        return;
      }
    } else {
      const cleanLen = resetCode.replace(/[^A-Z0-9]/gi, '').length;
      const expectedLen = resetMode === 'recovery_key' ? 16 : 8;
      if (cleanLen !== expectedLen) {
        setError(
          resetMode === 'recovery_key'
            ? 'Enter your full 16-character recovery key (XXXX-XXXX-XXXX-XXXX).'
            : 'Enter the full 8-character verification code (XXXX-XXXX).',
        );
        return;
      }
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      setError('New password must be between 6 and 128 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await api.confirmPasswordReset({
        email: trimmedEmail,
        code: resetCode,
        newPassword,
        mode: resetMode,
      });
      backToLogin('Password updated. Log in with your new password.');
    } catch (err) {
      setResetCodeVerified(false);
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Unable to reset password. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const pillInputClass = isNeon
    ? 'neu-inset w-full h-12 rounded-full pl-11 pr-4 text-[14.5px] text-ink placeholder:text-ink-muted focus:outline-none'
    : 'neu-inset-soft w-full h-12 rounded-full pl-11 pr-4 text-[14.5px] text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand/35 transition-shadow';

  const pillInputPlainClass = isNeon
    ? 'neu-inset w-full h-12 rounded-full px-4 text-[14.5px] text-ink placeholder:text-ink-muted focus:outline-none'
    : 'neu-inset-soft w-full h-12 rounded-full px-4 text-[14.5px] text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand/35 transition-shadow';

  const primaryBtnClass = isNeon
    ? 'rgb-cta-btn relative w-full h-[52px] px-5 rounded-full text-[15px] font-semibold inline-flex items-center justify-center gap-2 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00ffcc]'
    : 'relative w-full h-[52px] px-5 rounded-full bg-brand hover:bg-brand-strong active:scale-[0.99] text-white text-[15px] font-semibold shadow-md inline-flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-brand';

  return (
    <div
      className={`relative min-h-dvh w-full overflow-x-hidden overflow-y-auto flex flex-col justify-center ${
        isNeon
          ? 'bg-[#080a0f]'
          : theme === 'dark'
            ? 'bg-[#0a1110]'
            : 'bg-gradient-to-br from-[#eef4fc] via-[#e4ecf8] to-[#dbe5f5]'
      }`}
    >
      {/* Atmospheric Cyberpunk Matrix background + multi-color RGB ambient lighting */}
      {isNeon && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
          {!imageFailed && (
            <img
              src={HACK_BACKDROP_URL}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center opacity-28"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-br from-[#07090f]/92 via-[#0a0c13]/82 to-[#09070f]/92" />
          <MatrixRainCanvas opacityClass="opacity-45" rgbMode />

          {/* Ambient multi-color RGB volumetric blooms */}
          <div className="absolute -top-32 -left-24 w-[420px] h-[420px] rounded-full bg-[#00ffcc]/12 blur-[110px]" />
          <div className="absolute top-1/3 right-[-120px] w-[440px] h-[440px] rounded-full bg-[#ff2a85]/14 blur-[120px]" />
          <div className="absolute -bottom-32 left-1/3 w-[380px] h-[380px] rounded-full bg-[#8b5cf6]/14 blur-[110px]" />

          {/* Sculpted dark neumorphic decorative rings echoing the soft neumorphic reference */}
          <div className="neu-orb-cyan hidden sm:block absolute -top-28 -left-28 w-72 h-72 rounded-full opacity-70" />
          <div className="neu-orb-pink hidden md:block absolute top-1/4 -right-16 w-40 h-40 rounded-full opacity-75" />
          <div className="neu-orb-cyan hidden md:block absolute -bottom-24 -left-16 w-56 h-56 rounded-full opacity-60" />
          <div className="neu-orb-pink hidden sm:block absolute -bottom-32 -right-24 w-72 h-72 rounded-full opacity-65" />
        </div>
      )}

      {/* Soft light-mode floating neumorphic corner shapes */}
      {theme === 'light' && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
          <div className="neu-card-soft hidden sm:block absolute -top-28 -left-28 w-72 h-72 rounded-full opacity-75" />
          <div className="neu-card-soft hidden md:block absolute top-1/4 -right-14 w-36 h-36 rounded-full opacity-80" />
          <div className="neu-card-soft hidden sm:block absolute -bottom-28 -right-24 w-72 h-72 rounded-full opacity-75" />
        </div>
      )}

      {/* Floating top-right theme switcher tile */}
      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-30">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={
            theme === 'neon'
              ? 'Theme: Cyber RGB Matrix (switch to Dark)'
              : theme === 'dark'
                ? 'Theme: Dark (switch to Light)'
                : 'Theme: Light (switch to Cyber RGB Matrix)'
          }
          title={
            theme === 'neon'
              ? 'Cyber RGB · Click for Dark'
              : theme === 'dark'
                ? 'Dark · Click for Light'
                : 'Light · Click for Cyber RGB'
          }
          className={`h-11 px-3.5 rounded-2xl inline-flex items-center gap-2 text-xs font-semibold transition-all whitespace-nowrap ${
            isNeon
              ? 'neu-tile text-[#00ffcc]'
              : 'neu-card-soft text-ink-secondary hover:text-ink'
          }`}
        >
          {theme === 'neon' ? (
            <Terminal className="w-4 h-4 text-[#00ffcc]" />
          ) : theme === 'dark' ? (
            <Sun className="w-4 h-4 text-brand-deep" />
          ) : (
            <Moon className="w-4 h-4 text-ink" />
          )}
          <span className="hidden sm:inline">
            {theme === 'neon' ? 'Cyber RGB' : theme === 'dark' ? 'Dark' : 'Light'}
          </span>
        </button>
      </div>

      {/* Main Responsive Split Container */}
      <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-8 py-14 sm:py-16 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Column: CyberKing Brand Showcase + Exact Description + Creator Credits QR */}
          <aside className="lg:col-span-6 order-2 lg:order-1 flex flex-col gap-6">
            <div className="flex items-center gap-4">
              <div
                className={`w-16 h-16 rounded-[20px] p-1.5 shrink-0 flex items-center justify-center ${
                  isNeon ? 'neu-logo-squircle' : 'neu-card-soft'
                }`}
              >
                <img
                  src={CYBERKING_LOGO_URL}
                  alt="CyberKing logo"
                  referrerPolicy="no-referrer"
                  className="w-full h-full rounded-[14px] object-cover"
                />
              </div>
              <div className="min-w-0">
                <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-ink-muted block">
                  Real-Time Messaging
                </span>
                <h1
                  className={`font-display text-4xl sm:text-5xl font-bold tracking-tight leading-none mt-1 ${
                    isNeon ? 'rgb-text' : 'text-ink'
                  }`}
                >
                  CyberKing
                </h1>
              </div>
            </div>

            <div
              className={`rounded-2xl p-5 sm:p-6 ${
                isNeon ? 'neu-card' : 'neu-card-soft'
              }`}
            >
              <p className="text-[15px] sm:text-base leading-relaxed text-ink-secondary">
                CyberKing is a real-time messaging platform built for instant private chats, group
                conversations, voice notes, and media sharing—bringing the familiar, effortless
                experience of WhatsApp with a vibrant modern aesthetic.
              </p>

              <dl
                className={`mt-5 pt-5 border-t grid grid-cols-3 gap-4 ${
                  isNeon ? 'border-white/10' : 'border-hairline'
                }`}
              >
                <div>
                  <dt className="text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                    Identity
                  </dt>
                  <dd
                    className={`mt-1 text-sm font-semibold font-mono ${
                      isNeon ? 'text-[#00ffcc]' : 'text-ink'
                    }`}
                  >
                    @handle
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                    AI Companion
                  </dt>
                  <dd
                    className={`mt-1 text-sm font-semibold ${
                      isNeon ? 'text-[#ff5ca3]' : 'text-ink'
                    }`}
                  >
                    Mia · EN / ML
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                    Delivery
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-ink">Live sync</dd>
                </div>
              </dl>
            </div>

            {/* Creator Credits & Instagram QR + Telegram Placeholder */}
            <CreatorCreditsCard theme={theme} />
          </aside>

          {/* Right Column: Soft Neumorphic Login & Welcome Card */}
          <main className="lg:col-span-6 order-1 lg:order-2 flex justify-center lg:justify-end">
            <div
              className={`w-full max-w-[440px] rounded-[32px] p-7 sm:p-9 ${
                isNeon ? 'neu-card' : 'neu-card-soft'
              }`}
            >
              {googlePending ? (
                <>
                  <button
                    type="button"
                    onClick={() => backToLogin()}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back to log in
                  </button>

                  <div className="mt-6 text-center">
                    <h2 className="font-display text-2xl font-bold tracking-tight text-ink">
                      {hasUsers === false ? 'Claim admin handle' : 'Choose your user ID'}
                    </h2>
                    <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
                      Signed in as{' '}
                      <span className="font-medium text-ink">{googlePending.email}</span>.{' '}
                      {hasUsers === false
                        ? 'Pick a handle to finish setting up the administrator account.'
                        : 'Pick a unique handle below to start messaging right away.'}
                    </p>
                  </div>

                  <form onSubmit={handleCompleteGoogleSignup} noValidate className="mt-6 space-y-4">
                    <div>
                      <div className="flex items-baseline justify-between gap-2 px-1 mb-1.5">
                        <label
                          htmlFor="google-userid"
                          className="text-xs font-semibold uppercase tracking-wider text-ink-secondary"
                        >
                          User ID
                        </label>
                        <span className="text-[11px] text-ink-muted">3–20 chars · a-z, 0-9, _</span>
                      </div>
                      <div className="relative">
                        <AtSign
                          aria-hidden="true"
                          className="pointer-events-none w-4 h-4 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2"
                        />
                        <input
                          id="google-userid"
                          type="text"
                          autoComplete="username"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          autoFocus
                          required
                          maxLength={20}
                          value={googlePending.userId}
                          onChange={(e) =>
                            setGooglePending((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    userId: e.target.value.toLowerCase().replace(/\s+/g, ''),
                                  }
                                : prev,
                            )
                          }
                          placeholder="choose_a_user_id"
                          aria-invalid={!pendingUserIdValid}
                          className={`${pillInputClass} font-mono ${
                            !pendingUserIdValid ? '!border-rose-500' : ''
                          }`}
                        />
                      </div>
                      {!pendingUserIdValid && (
                        <p className="mt-1.5 px-2 text-xs text-rose-500">
                          Use 3–20 lowercase letters, numbers, or underscores.
                        </p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-baseline justify-between gap-2 px-1 mb-1.5">
                        <label
                          htmlFor="google-displayname"
                          className="text-xs font-semibold uppercase tracking-wider text-ink-secondary"
                        >
                          Display name
                        </label>
                        <span className="text-[11px] text-ink-muted">Optional</span>
                      </div>
                      <div className="relative">
                        <User
                          aria-hidden="true"
                          className="pointer-events-none w-4 h-4 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2"
                        />
                        <input
                          id="google-displayname"
                          type="text"
                          autoComplete="name"
                          maxLength={40}
                          value={googlePending.displayName}
                          onChange={(e) =>
                            setGooglePending((prev) =>
                              prev ? { ...prev, displayName: e.target.value } : prev,
                            )
                          }
                          placeholder="How others see you"
                          className={pillInputClass}
                        />
                      </div>
                    </div>

                    {error && (
                      <div
                        role="alert"
                        className="px-4 py-2.5 rounded-2xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-400"
                      >
                        {error}
                      </div>
                    )}

                    <button type="submit" disabled={submitting} className={primaryBtnClass}>
                      <span>{submitting ? 'Creating account...' : 'Continue to CyberKing'}</span>
                      <span
                        aria-hidden="true"
                        className="absolute right-2.5 w-8 h-8 rounded-full bg-white/20 flex items-center justify-center"
                      >
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </button>
                  </form>
                </>
              ) : resetStep === 'request' ? (
                <>
                  <button
                    type="button"
                    onClick={() => backToLogin()}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back to log in
                  </button>

                  <div className="mt-6 text-center">
                    <h2 className="font-display text-2xl font-bold tracking-tight text-ink">
                      Reset Password
                    </h2>
                    <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
                      {emailDeliveryConfigured
                        ? 'Enter your account email and we will send a one-time verification code valid for 15 minutes.'
                        : 'Enter your account email to request a one-time verification code from an administrator, or use your saved recovery key.'}
                    </p>
                  </div>

                  <form onSubmit={handleRequestReset} noValidate className="mt-6 space-y-4">
                    <div className="relative">
                      <label htmlFor="reset-request-email" className="sr-only">
                        Email
                      </label>
                      <Mail
                        aria-hidden="true"
                        className="pointer-events-none w-4 h-4 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2"
                      />
                      <input
                        id="reset-request-email"
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={254}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Account email address"
                        className={pillInputClass}
                      />
                    </div>

                    {error && (
                      <div
                        role="alert"
                        className="px-4 py-2.5 rounded-2xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-400"
                      >
                        {error}
                      </div>
                    )}

                    <button type="submit" disabled={submitting} className={primaryBtnClass}>
                      <span>
                        {submitting
                          ? 'Submitting...'
                          : emailDeliveryConfigured
                            ? 'Send code'
                            : 'Request code'}
                      </span>
                      <span
                        aria-hidden="true"
                        className="absolute right-2.5 w-8 h-8 rounded-full bg-white/20 flex items-center justify-center"
                      >
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </button>
                  </form>

                  <p className="mt-6 text-center text-xs text-ink-secondary">
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setResetInfo(null);
                        setResetStep('confirm');
                      }}
                      className={`font-semibold hover:underline underline-offset-4 ${
                        isNeon ? 'text-[#00ffcc]' : 'text-brand-deep'
                      }`}
                    >
                      Already have a code or recovery key?
                    </button>
                  </p>
                </>
              ) : resetStep === 'confirm' ? (
                <>
                  <div className="flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => backToLogin()}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setResetStep('request');
                      }}
                      className={`text-xs font-semibold hover:underline underline-offset-4 ${
                        isNeon ? 'text-[#00ffcc]' : 'text-brand-deep'
                      }`}
                    >
                      Request new code
                    </button>
                  </div>

                  <div className="mt-5 text-center">
                    <h2 className="font-display text-2xl font-bold tracking-tight text-ink">
                      Verify &amp; Set Password
                    </h2>
                    <p className="mt-1.5 text-xs text-ink-secondary leading-relaxed">
                      Enter your one-time code or recovery key. Existing sessions will be signed
                      out.
                    </p>
                  </div>

                  {resetInfo && (
                    <div
                      role="status"
                      className="mt-4 px-4 py-2.5 rounded-2xl bg-brand-tint border border-brand-border text-xs text-brand-deep leading-relaxed"
                    >
                      {resetInfo}
                    </div>
                  )}

                  <div
                    role="tablist"
                    aria-label="Verification method"
                    className={`mt-5 grid ${
                      ownerRecoveryConfigured ? 'grid-cols-3' : 'grid-cols-2'
                    } p-1 rounded-full ${isNeon ? 'neu-inset' : 'neu-inset-soft'}`}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={resetMode === 'code'}
                      onClick={() => {
                        setResetMode('code');
                        setResetCode('');
                        setResetCodeVerified(false);
                        setError('');
                      }}
                      className={`py-2 px-2 text-xs font-semibold rounded-full transition-all whitespace-nowrap ${
                        resetMode === 'code'
                          ? isNeon
                            ? 'rgb-nav-pill-active'
                            : 'bg-surface text-ink shadow-xs'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      Reset code
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={resetMode === 'recovery_key'}
                      onClick={() => {
                        setResetMode('recovery_key');
                        setResetCode('');
                        setResetCodeVerified(false);
                        setError('');
                      }}
                      className={`py-2 px-2 text-xs font-semibold rounded-full transition-all whitespace-nowrap ${
                        resetMode === 'recovery_key'
                          ? isNeon
                            ? 'rgb-nav-pill-active'
                            : 'bg-surface text-ink shadow-xs'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      Recovery key
                    </button>
                    {ownerRecoveryConfigured && (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={resetMode === 'owner_passcode'}
                        onClick={() => {
                          setResetMode('owner_passcode');
                          setResetCode('');
                          setResetCodeVerified(false);
                          setError('');
                        }}
                        className={`py-2 px-2 text-xs font-semibold rounded-full transition-all whitespace-nowrap ${
                          resetMode === 'owner_passcode'
                            ? isNeon
                              ? 'rgb-nav-pill-active'
                              : 'bg-surface text-ink shadow-xs'
                            : 'text-ink-secondary hover:text-ink'
                        }`}
                      >
                        Owner key
                      </button>
                    )}
                  </div>

                  <form onSubmit={handleConfirmReset} noValidate className="mt-5 space-y-3.5">
                    <div className="relative">
                      <label htmlFor="reset-confirm-email" className="sr-only">
                        Email
                      </label>
                      <Mail
                        aria-hidden="true"
                        className="pointer-events-none w-4 h-4 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2"
                      />
                      <input
                        id="reset-confirm-email"
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={254}
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setResetCodeVerified(false);
                        }}
                        placeholder="you@example.com"
                        className={pillInputClass}
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 px-2 mb-1">
                        <label
                          htmlFor="reset-code"
                          className="text-[11px] font-medium text-ink-secondary"
                        >
                          {resetMode === 'owner_passcode'
                            ? 'Owner recovery passcode'
                            : resetMode === 'recovery_key'
                              ? 'Personal recovery key'
                              : 'Verification code'}
                        </label>
                        {resetMode === 'code' && resetCodeVerified ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#00ffcc]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verified
                          </span>
                        ) : (
                          <span className="text-[10.5px] text-ink-muted">
                            {resetMode === 'owner_passcode'
                              ? 'Server secret'
                              : resetMode === 'recovery_key'
                                ? '16 chars'
                                : '15 min TTL'}
                          </span>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <input
                          id="reset-code"
                          type={resetMode === 'owner_passcode' ? 'password' : 'text'}
                          autoComplete="one-time-code"
                          autoCapitalize={resetMode === 'owner_passcode' ? 'none' : 'characters'}
                          autoCorrect="off"
                          spellCheck={false}
                          required
                          maxLength={resetMode === 'owner_passcode' ? 256 : 24}
                          value={resetCode}
                          onChange={(e) => {
                            if (resetMode === 'owner_passcode') {
                              setResetCode(e.target.value);
                            } else {
                              setResetCode(
                                formatCodeInput(
                                  e.target.value,
                                  resetMode === 'recovery_key' ? 4 : 2,
                                ),
                              );
                            }
                            setResetCodeVerified(false);
                          }}
                          placeholder={
                            resetMode === 'owner_passcode'
                              ? 'Server recovery passcode'
                              : resetMode === 'recovery_key'
                                ? 'XXXX-XXXX-XXXX-XXXX'
                                : 'XXXX-XXXX'
                          }
                          className={`${pillInputPlainClass} flex-1 min-w-0 ${
                            resetMode === 'owner_passcode' ? '' : 'font-mono tracking-wider'
                          }`}
                        />
                        {resetMode === 'code' && (
                          <button
                            type="button"
                            disabled={
                              verifyingCode ||
                              resetCode.replace(/[^A-Z0-9]/gi, '').length !== 8
                            }
                            onClick={() => void handleVerifyCode()}
                            className={`h-12 px-4 rounded-full text-xs font-semibold whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                              isNeon
                                ? 'neu-tile text-[#00ffcc]'
                                : 'border border-hairline-strong bg-surface hover:bg-canvas text-ink'
                            }`}
                          >
                            {verifyingCode ? 'Checking...' : 'Verify'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="relative">
                      <label htmlFor="reset-new-password" className="sr-only">
                        New password
                      </label>
                      <Lock
                        aria-hidden="true"
                        className="pointer-events-none w-4 h-4 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2"
                      />
                      <input
                        id="reset-new-password"
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        maxLength={128}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="New password (min 6 chars)"
                        className={`${pillInputClass} !pr-12`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                        className="absolute inset-y-0 right-1 flex items-center px-3 text-ink-muted hover:text-ink"
                      >
                        {showNewPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    <div className="relative">
                      <label htmlFor="reset-confirm-password" className="sr-only">
                        Confirm new password
                      </label>
                      <Lock
                        aria-hidden="true"
                        className="pointer-events-none w-4 h-4 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2"
                      />
                      <input
                        id="reset-confirm-password"
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        maxLength={128}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm new password"
                        className={pillInputClass}
                      />
                    </div>

                    {error && (
                      <div
                        role="alert"
                        className="px-4 py-2.5 rounded-2xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-400"
                      >
                        {error}
                      </div>
                    )}

                    <button type="submit" disabled={submitting} className={primaryBtnClass}>
                      <span>{submitting ? 'Updating...' : 'Reset password'}</span>
                      <span
                        aria-hidden="true"
                        className="absolute right-2.5 w-8 h-8 rounded-full bg-white/20 flex items-center justify-center"
                      >
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </button>
                  </form>
                </>
              ) : (
                <>
                  {/* Centered Raised Extruded Logo Squircle */}
                  <div className="flex flex-col items-center text-center">
                    <div
                      className={`w-[88px] h-[88px] rounded-[26px] p-2 flex items-center justify-center ${
                        isNeon ? 'neu-logo-squircle' : 'neu-card-soft'
                      }`}
                    >
                      <img
                        src={CYBERKING_LOGO_URL}
                        alt="CyberKing emblem"
                        referrerPolicy="no-referrer"
                        className="w-full h-full rounded-[19px] object-cover"
                      />
                    </div>

                    <h2 className="mt-5 font-display text-[1.9rem] leading-tight font-bold tracking-tight text-ink">
                      {isSignup
                        ? hasUsers === false
                          ? 'Claim Admin'
                          : 'Create Account'
                        : 'Welcome Back'}
                    </h2>
                    <p className="mt-1.5 text-xs sm:text-[13px] tracking-[0.16em] text-ink-muted">
                      {isSignup
                        ? hasUsers === false
                          ? 'Initialize your workspace'
                          : 'Join CyberKing today'
                        : 'Sign in to continue'}
                    </p>
                  </div>

                  {/* Inset Segmented Mode Switcher */}
                  <div
                    role="tablist"
                    aria-label="Account mode"
                    className={`mt-6 grid grid-cols-2 p-1 rounded-full ${
                      isNeon ? 'neu-inset' : 'neu-inset-soft'
                    }`}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={!isSignup}
                      onClick={() => switchMode(false)}
                      className={`py-2 px-4 text-xs sm:text-sm font-semibold rounded-full transition-all whitespace-nowrap ${
                        !isSignup
                          ? isNeon
                            ? 'rgb-nav-pill-active'
                            : 'bg-surface text-ink shadow-xs'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      Log in
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isSignup}
                      onClick={() => switchMode(true)}
                      className={`py-2 px-4 text-xs sm:text-sm font-semibold rounded-full transition-all whitespace-nowrap ${
                        isSignup
                          ? isNeon
                            ? 'rgb-nav-pill-active'
                            : 'bg-surface text-ink shadow-xs'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      Sign up
                    </button>
                  </div>

                  {activeNotice && (
                    <div
                      role="status"
                      className="mt-4 px-4 py-2.5 rounded-2xl bg-brand-tint border border-brand-border text-xs text-brand-deep text-center"
                    >
                      {activeNotice}
                    </div>
                  )}

                  <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-3.5">
                    <div className="relative">
                      <label htmlFor="auth-email" className="sr-only">
                        Email
                      </label>
                      <Mail
                        aria-hidden="true"
                        className={`pointer-events-none w-[17px] h-[17px] absolute left-4 top-1/2 -translate-y-1/2 ${
                          isNeon ? 'text-[#00ffcc]/70' : 'text-ink-muted'
                        }`}
                      />
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={254}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Email address"
                        className={pillInputClass}
                      />
                    </div>

                    {isSignup && (
                      <>
                        <div>
                          <div className="relative">
                            <label htmlFor="auth-userid" className="sr-only">
                              User ID
                            </label>
                            <AtSign
                              aria-hidden="true"
                              className={`pointer-events-none w-[17px] h-[17px] absolute left-4 top-1/2 -translate-y-1/2 ${
                                isNeon ? 'text-[#a855f7]/80' : 'text-ink-muted'
                              }`}
                            />
                            <input
                              id="auth-userid"
                              type="text"
                              autoComplete="username"
                              autoCapitalize="none"
                              autoCorrect="off"
                              spellCheck={false}
                              required
                              maxLength={20}
                              value={userId}
                              onChange={(e) =>
                                setUserId(e.target.value.toLowerCase().replace(/\s+/g, ''))
                              }
                              placeholder="user_id (3–20 chars)"
                              aria-invalid={!userIdValid}
                              className={`${pillInputClass} font-mono ${
                                !userIdValid ? '!border-rose-500' : ''
                              }`}
                            />
                          </div>
                          {!userIdValid && (
                            <p className="mt-1 px-3 text-[11px] text-rose-400">
                              Use 3–20 lowercase letters, numbers, or underscores.
                            </p>
                          )}
                        </div>

                        <div className="relative">
                          <label htmlFor="auth-displayname" className="sr-only">
                            Display name (optional)
                          </label>
                          <User
                            aria-hidden="true"
                            className={`pointer-events-none w-[17px] h-[17px] absolute left-4 top-1/2 -translate-y-1/2 ${
                              isNeon ? 'text-[#00ffcc]/65' : 'text-ink-muted'
                            }`}
                          />
                          <input
                            id="auth-displayname"
                            type="text"
                            autoComplete="name"
                            maxLength={40}
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            placeholder="Display name (optional)"
                            className={pillInputClass}
                          />
                        </div>
                      </>
                    )}

                    <div className="relative">
                      <label htmlFor="auth-password" className="sr-only">
                        Password
                      </label>
                      <Lock
                        aria-hidden="true"
                        className={`pointer-events-none w-[17px] h-[17px] absolute left-4 top-1/2 -translate-y-1/2 ${
                          isNeon ? 'text-[#ff2a85]/75' : 'text-ink-muted'
                        }`}
                      />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={isSignup ? 'new-password' : 'current-password'}
                        required
                        minLength={6}
                        maxLength={128}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={isSignup ? 'Password (min 6 chars)' : 'Password'}
                        className={`${pillInputClass} !pr-12`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-1 flex items-center px-3 text-ink-muted hover:text-ink focus-visible:outline-none"
                      >
                        {showPassword ? (
                          <EyeOff className="w-[17px] h-[17px]" />
                        ) : (
                          <Eye className="w-[17px] h-[17px]" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-1 pt-0.5 text-xs">
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none text-ink-secondary hover:text-ink transition-colors">
                        <input
                          type="checkbox"
                          checked={rememberEmail}
                          onChange={(e) => {
                            const next = e.target.checked;
                            setRememberEmail(next);
                            persistRememberChoice(next, email);
                          }}
                          className="sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={`w-5 h-5 rounded-md flex items-center justify-center transition-all ${
                            rememberEmail
                              ? isNeon
                                ? 'bg-gradient-to-br from-[#00d4aa] via-[#7c3aed] to-[#ff2a85] text-white shadow-[0_0_10px_rgba(0,255,204,0.38)]'
                                : 'bg-brand text-white'
                              : isNeon
                                ? 'neu-inset text-transparent'
                                : 'neu-inset-soft text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={3} />
                        </span>
                        <span className="font-medium">Remember Me</span>
                      </label>

                      {!isSignup ? (
                        <button
                          type="button"
                          onClick={() => openResetFlow('request')}
                          className={`font-semibold hover:underline underline-offset-4 focus-visible:outline-none ${
                            isNeon ? 'text-[#00ffcc]' : 'text-brand-deep'
                          }`}
                        >
                          Forgot Password?
                        </button>
                      ) : (
                        <span className="text-[11px] text-ink-muted">Min 6 chars</span>
                      )}
                    </div>

                    {error && (
                      <div
                        role="alert"
                        className="px-4 py-2.5 rounded-2xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-400"
                      >
                        {error}
                      </div>
                    )}

                    <div className="pt-1.5">
                      <button
                        type="submit"
                        disabled={submitting || googleBusy}
                        className={primaryBtnClass}
                      >
                        <span>
                          {submitting
                            ? isSignup
                              ? 'Creating account...'
                              : 'Signing in...'
                            : isSignup
                              ? hasUsers === false
                                ? 'Create Admin'
                                : 'Sign Up'
                              : 'Login'}
                        </span>
                        <span
                          aria-hidden="true"
                          className="absolute right-2.5 w-8 h-8 rounded-full bg-white/20 flex items-center justify-center"
                        >
                          <ArrowRight className="w-4 h-4" />
                        </span>
                      </button>
                    </div>
                  </form>

                  {googleAuthEnabled && (
                    <div className="mt-6">
                      <div className="relative flex items-center" aria-hidden="true">
                        <div className="flex-1 h-px bg-hairline-strong/60" />
                        <span className="px-3 text-[10px] font-mono uppercase tracking-[0.2em] text-ink-muted whitespace-nowrap">
                          OR CONTINUE WITH
                        </span>
                        <div className="flex-1 h-px bg-hairline-strong/60" />
                      </div>

                      <div className="mt-4 flex justify-center">
                        <button
                          type="button"
                          disabled={googleBusy || submitting}
                          onClick={() => void handleGoogleClick()}
                          className={`h-12 px-6 rounded-2xl inline-flex items-center justify-center gap-2.5 text-sm font-semibold disabled:opacity-55 disabled:cursor-not-allowed ${
                            isNeon
                              ? 'neu-tile text-ink'
                              : 'neu-card-soft text-ink hover:brightness-98'
                          }`}
                        >
                          <GoogleLogo />
                          <span>
                            {googleBusy
                              ? 'Connecting...'
                              : isSignup
                                ? 'Sign up with Google'
                                : 'Continue with Google'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  <p className="mt-6 text-center text-xs text-ink-secondary">
                    {isSignup ? 'Already have an account?' : 'New to CyberKing?'}{' '}
                    <button
                      type="button"
                      onClick={() => switchMode(!isSignup)}
                      className={`font-semibold hover:underline underline-offset-4 ${
                        isNeon ? 'text-[#ff5ca3]' : 'text-brand-deep'
                      }`}
                    >
                      {isSignup ? 'Login' : 'Create account'}
                    </button>
                  </p>

                  <p className="mt-5 text-center font-mono text-[10px] uppercase tracking-[0.22em] text-ink-muted">
                    Private · Instant · Real-Time
                  </p>
                </>
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
