import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { hasSavedProfile } from '../services/profile';

type AuthTab = 'login' | 'signup';

interface PasswordStrength {
  score: number;
  labelKey: string;
  color: string;
  hasLength: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
}

function computePasswordStrength(pw: string): PasswordStrength {
  const hasLength = pw.length >= 8;
  const hasNumber = /\d/.test(pw);
  const hasSymbol = /[^A-Za-z0-9]/.test(pw);
  const hasUpper = /[A-Z]/.test(pw);
  const hasLower = /[a-z]/.test(pw);

  let points = 0;
  if (hasLength) points++;
  if (hasNumber) points++;
  if (hasSymbol) points++;
  if (hasUpper && hasLower) points++;

  if (points <= 1) {
    return {
      score: 1,
      labelKey: 'auth.strengthWeak',
      color: 'text-tertiary',
      hasLength,
      hasNumber,
      hasSymbol,
    };
  }
  if (points === 2) {
    return {
      score: 2,
      labelKey: 'auth.strengthFair',
      color: 'text-secondary',
      hasLength,
      hasNumber,
      hasSymbol,
    };
  }
  if (points === 3) {
    return {
      score: 3,
      labelKey: 'auth.strengthGood',
      color: 'text-primary',
      hasLength,
      hasNumber,
      hasSymbol,
    };
  }
  return {
    score: 4,
    labelKey: 'auth.strengthStrong',
    color: 'text-primary',
    hasLength,
    hasNumber,
    hasSymbol,
  };
}

export const LoginPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { login, signUp } = useAuth();
  const { language, setLanguage } = useLanguage();

  const [tab, setTab] = useState<AuthTab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<{
    email?: string;
    password?: string;
    name?: string;
    general?: string;
  }>({});

  const strength = computePasswordStrength(password);

  const validate = (): boolean => {
    const nextErrors: typeof errors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      nextErrors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = 'Please enter a valid clinical email address.';
    }

    if (!password) {
      nextErrors.password = 'Password is required.';
    } else if (password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters long.';
    }

    if (tab === 'signup' && !fullName.trim()) {
      nextErrors.name = 'Full legal name is required for profile calibration.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    setErrors({});

    try {
      let user;
      if (tab === 'login') {
        user = await login(email, password, rememberMe);
      } else {
        user = await signUp(email, password, fullName, rememberMe);
      }

      const fromState = (location.state as { from?: { pathname: string } })?.from?.pathname;
      const destination = fromState || (hasSavedProfile(user.id) ? '/scan' : '/onboarding');
      navigate(destination, { replace: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed. Please verify credentials.';
      setErrors({ general: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6 relative">
      {/* Top Locale Selector Strip (Language Selector capsule from design) */}
      <div className="w-full max-w-5xl flex items-center justify-end py-2 mb-4 z-20">
        <div className="flex items-center gap-1 bg-surface-container-low px-2 py-1 rounded-full border border-surface-variant/40 shadow-sm">
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={`px-3 py-1 rounded-full font-label-sm text-label-sm transition-all cursor-pointer ${
              language === 'en'
                ? 'bg-primary text-on-primary font-semibold shadow-sm'
                : 'text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLanguage('hi')}
            className={`px-3 py-1 rounded-full font-label-sm text-label-sm transition-all cursor-pointer ${
              language === 'hi'
                ? 'bg-primary text-on-primary font-semibold shadow-sm'
                : 'text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            हिंदी
          </button>
          <button
            type="button"
            onClick={() => setLanguage('ar')}
            className={`px-3 py-1 rounded-full font-label-sm text-label-sm transition-all flex items-center gap-1 cursor-pointer ${
              language === 'ar'
                ? 'bg-primary text-on-primary font-semibold shadow-sm'
                : 'text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            <span>العربية</span>
            <span className="font-label-sm text-[10px] uppercase bg-surface-container px-1 py-0.5 rounded text-primary font-bold">
              RTL
            </span>
          </button>
        </div>
      </div>

      {/* Central 440px Interactive Auth Card */}
      <div className="w-full max-w-[440px] z-10 flex flex-col items-center">
        <div className="w-full bg-surface-container-lowest rounded-2xl shadow-xl shadow-surface-tint/5 p-6 sm:p-9 relative transition-all border border-surface-variant/30">
          {/* Clinical Brand Header */}
          <div className="flex flex-col items-center text-center">
            <div className="w-12 h-12 p-3 bg-surface-container-low rounded-2xl flex items-center justify-center text-primary mb-3 shadow-inner">
              <span
                className="material-symbols-outlined text-[28px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                eco
              </span>
            </div>
            <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight">
              {tab === 'login' ? t('auth.welcomeBack') : t('auth.createAccount')}
            </h1>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-1.5 max-w-[340px]">
              {tab === 'login' ? t('auth.loginSubtitle') : t('auth.signUpSubtitle')}
            </p>
          </div>

          {/* Segmented Pill Tab Switcher */}
          <div
            className="grid grid-cols-2 p-1 bg-surface-container-low rounded-xl mt-6 relative"
            role="tablist"
            aria-label="Authentication Type"
          >
            <button
              id="tab-login"
              role="tab"
              type="button"
              aria-selected={tab === 'login'}
              onClick={() => {
                setTab('login');
                setErrors({});
              }}
              className={`py-2.5 rounded-lg font-label-md text-label-md transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                tab === 'login'
                  ? 'bg-primary text-on-primary font-semibold shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">login</span>
              <span>{t('auth.logIn')}</span>
            </button>
            <button
              id="tab-signup"
              role="tab"
              type="button"
              aria-selected={tab === 'signup'}
              onClick={() => {
                setTab('signup');
                setErrors({});
              }}
              className={`py-2.5 rounded-lg font-label-md text-label-md transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                tab === 'signup'
                  ? 'bg-primary text-on-primary font-semibold shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">person_add</span>
              <span>{t('auth.signUp')}</span>
            </button>
          </div>

          {/* General Error Banner */}
          {errors.general && (
            <div className="mt-4 p-3 rounded-xl bg-error-container text-on-error-container text-body-sm flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5 text-error">
                error
              </span>
              <span className="text-[13px] leading-tight font-medium">
                {errors.general}
              </span>
            </div>
          )}

          {/* Auth Form */}
          <form className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
            {/* Full Name Field (Sign-up only) */}
            {tab === 'signup' && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="input-fullname"
                  className="font-label-sm text-label-sm text-on-surface font-semibold flex items-center justify-between"
                >
                  {t('auth.fullNameLabel')}
                </label>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined absolute start-3.5 text-outline text-[20px] pointer-events-none"
                    aria-hidden="true"
                  >
                    badge
                  </span>
                  <input
                    id="input-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                    }}
                    placeholder={t('auth.fullNamePlaceholder')}
                    className={`w-full h-[50px] ps-11 pe-4 bg-surface-container-low/50 hover:bg-surface-container-low rounded-xl font-body-md text-body-md text-on-surface placeholder:text-outline focus:bg-surface-container-lowest focus:outline-none transition-all ${
                      errors.name
                        ? 'ring-2 ring-error border-transparent'
                        : 'focus:ring-2 focus:ring-primary'
                    }`}
                  />
                </div>
                {errors.name && (
                  <span className="font-label-sm text-[11px] text-error flex items-center gap-1 mt-0.5">
                    <span className="material-symbols-outlined text-[13px]">error</span>
                    {errors.name}
                  </span>
                )}
              </div>
            )}

            {/* Email Address Field */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="input-email"
                className="font-label-sm text-label-sm text-on-surface font-semibold flex items-center justify-between"
              >
                {t('auth.emailLabel')}
              </label>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined absolute start-3.5 text-outline text-[20px] pointer-events-none"
                  aria-hidden="true"
                >
                  mail
                </span>
                <input
                  id="input-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  placeholder={t('auth.emailPlaceholder')}
                  className={`w-full h-[50px] ps-11 pe-4 bg-surface-container-low/50 hover:bg-surface-container-low rounded-xl font-body-md text-body-md text-on-surface placeholder:text-outline focus:bg-surface-container-lowest focus:outline-none transition-all ${
                    errors.email
                      ? 'ring-2 ring-error border-transparent'
                      : 'focus:ring-2 focus:ring-primary'
                  }`}
                />
              </div>
              {errors.email && (
                <span className="font-label-sm text-[11px] text-error flex items-center gap-1 mt-0.5">
                  <span className="material-symbols-outlined text-[13px]">error</span>
                  {errors.email}
                </span>
              )}
            </div>

            {/* Password Field */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="input-password"
                className="font-label-sm text-label-sm text-on-surface font-semibold flex items-center justify-between"
              >
                {t('auth.passwordLabel')}
              </label>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined absolute start-3.5 text-outline text-[20px] pointer-events-none"
                  aria-hidden="true"
                >
                  lock
                </span>
                <input
                  id="input-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                  placeholder="••••••••••••"
                  className={`w-full h-[50px] ps-11 pe-11 bg-surface-container-low/50 hover:bg-surface-container-low rounded-xl font-body-md text-body-md text-on-surface placeholder:text-outline focus:bg-surface-container-lowest focus:outline-none transition-all ${
                    showPassword ? '' : 'tracking-widest'
                  } ${
                    errors.password
                      ? 'ring-2 ring-error border-transparent'
                      : 'focus:ring-2 focus:ring-primary'
                  }`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute end-3.5 text-outline hover:text-on-surface transition-colors p-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
              {errors.password && (
                <span className="font-label-sm text-[11px] text-error flex items-center gap-1 mt-0.5">
                  <span className="material-symbols-outlined text-[13px]">error</span>
                  {errors.password}
                </span>
              )}

              {/* Dynamic Password Strength Gauge */}
              {password.length > 0 && (
                <div className="flex flex-col gap-1.5 mt-1 pt-1 bg-surface-container-low/40 p-2.5 rounded-lg border border-surface-variant/30">
                  <div className="flex items-center justify-between font-label-sm text-[11px] text-on-surface-variant">
                    <span>{t('auth.passwordStrength')}</span>
                    <span className={`font-semibold ${strength.color}`}>
                      {t(strength.labelKey)}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 h-1.5 w-full">
                    <div
                      className={`h-full rounded-full transition-all ${
                        strength.score >= 1
                          ? strength.score >= 3
                            ? 'bg-primary'
                            : strength.score === 2
                            ? 'bg-secondary'
                            : 'bg-tertiary'
                          : 'bg-surface-variant'
                      }`}
                    />
                    <div
                      className={`h-full rounded-full transition-all ${
                        strength.score >= 2
                          ? strength.score >= 3
                            ? 'bg-primary'
                            : 'bg-secondary'
                          : 'bg-surface-variant'
                      }`}
                    />
                    <div
                      className={`h-full rounded-full transition-all ${
                        strength.score >= 3 ? 'bg-primary' : 'bg-surface-variant'
                      }`}
                    />
                    <div
                      className={`h-full rounded-full transition-all ${
                        strength.score >= 4 ? 'bg-primary' : 'bg-surface-variant'
                      }`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-on-surface-variant pt-0.5">
                    <span className="flex items-center gap-1 font-label-sm">
                      <span
                        className={`material-symbols-outlined text-[14px] ${
                          strength.hasLength ? 'text-primary' : 'text-outline-variant'
                        }`}
                      >
                        {strength.hasLength ? 'check_circle' : 'circle'}
                      </span>
                      8+ chars
                    </span>
                    <span className="flex items-center gap-1 font-label-sm">
                      <span
                        className={`material-symbols-outlined text-[14px] ${
                          strength.hasNumber ? 'text-primary' : 'text-outline-variant'
                        }`}
                      >
                        {strength.hasNumber ? 'check_circle' : 'circle'}
                      </span>
                      Number
                    </span>
                    <span className="flex items-center gap-1 font-label-sm">
                      <span
                        className={`material-symbols-outlined text-[14px] ${
                          strength.hasSymbol ? 'text-primary' : 'text-outline-variant'
                        }`}
                      >
                        {strength.hasSymbol ? 'check_circle' : 'circle'}
                      </span>
                      Symbol
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Remember Me Toggle */}
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded text-primary focus:ring-primary border-outline-variant bg-surface-container-low cursor-pointer"
                />
                <span className="font-label-sm text-label-sm text-on-surface-variant">
                  {t('auth.rememberMe')}
                </span>
              </label>
            </div>

            {/* Primary Submit Action Button */}
            <button
              id="btn-submit"
              type="submit"
              disabled={isSubmitting}
              className="w-full h-[52px] bg-primary text-on-primary hover:bg-primary-container rounded-xl font-label-lg text-label-lg font-semibold shadow-md shadow-primary/20 hover:shadow-lg transition-all flex items-center justify-center gap-2 mt-2 cursor-pointer disabled:opacity-60"
            >
              <span>
                {isSubmitting
                  ? t('auth.submitting')
                  : tab === 'login'
                  ? t('auth.logIn')
                  : t('auth.signUp')}
              </span>
              <span className="material-symbols-outlined rtl-flip text-[20px]">
                arrow_forward
              </span>
            </button>
          </form>

          {/* Cryptographic Protection & Privacy Note */}
          <div className="mt-6 pt-4 bg-surface-container-low/40 -mx-6 -mb-6 sm:-mx-9 sm:-mb-9 px-6 py-4 rounded-b-2xl flex items-start gap-2.5 border-t border-surface-variant/30">
            <span
              className="material-symbols-outlined text-primary text-[18px] shrink-0 mt-0.5"
              aria-hidden="true"
            >
              lock_person
            </span>
            <p className="font-label-sm text-[12px] leading-[18px] text-on-surface-variant">
              {t('auth.secureStorageNotice')}
            </p>
          </div>
        </div>

        {/* Out-of-Card Switcher */}
        <div className="flex flex-col items-center text-center mt-6 gap-2">
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            <span>
              {tab === 'login'
                ? "Don't have a calibrated profile yet?"
                : 'Already have an existing profile?'}
            </span>
            <button
              id="btn-toggle-flow"
              type="button"
              onClick={() => {
                setTab((prev) => (prev === 'login' ? 'signup' : 'login'));
                setErrors({});
              }}
              className="font-label-md text-label-md text-primary font-semibold hover:underline ms-1 cursor-pointer"
            >
              {tab === 'login' ? t('auth.signUp') : t('auth.logIn')}
            </button>
          </p>
        </div>
      </div>

      <div className="w-full h-4" />
    </div>
  );
};
