import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useLanguage, type LanguageCode } from '../../context/LanguageContext';

export const Header: React.FC = () => {
  const { t } = useTranslation();
  const { user, isAuthenticated } = useAuth();
  const { language, setLanguage } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  // Compute initials from real user name
  const userInitials = React.useMemo(() => {
    if (!user || !user.name) return '';
    const parts = user.name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }, [user]);

  const navLinks = [
    { path: '/scan', label: t('nav.liveScanner') },
    { path: '/review', label: t('nav.reviewOcr') },
    { path: '/result', label: t('nav.suitabilityReport') },
  ];

  return (
    <header className="fixed top-0 start-0 end-0 z-50 bg-surface-container-lowest shadow-[0_1px_8px_rgba(0,0,0,0.04)] border-b border-surface-container-low/60">
      <div className="h-20 max-w-7xl mx-auto px-gutter flex items-center justify-between gap-space-md">
        {/* Left / Start: Brand Identity & Nav */}
        <div className="flex items-center gap-space-lg">
          <Link
            to={isAuthenticated ? '/scan' : '/login'}
            className="flex items-center gap-space-sm group"
            aria-label={t('common.appName')}
          >
            {/* Self-hosted Botanical Logo Emblem */}
            <div className="w-8 h-8 rounded-lg bg-primary text-on-primary flex items-center justify-center shadow-sm shrink-0 group-hover:bg-primary-container transition-colors">
              <span
                className="material-symbols-outlined text-[20px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                spa
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-headline-sm text-headline-sm text-primary tracking-tight font-bold leading-tight">
                {t('common.appName')}
              </span>
              <span className="font-label-sm text-[11px] leading-tight text-on-surface-variant font-medium hidden sm:block">
                {t('common.appTagline')}
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          {isAuthenticated && (
            <nav
              aria-label="Primary Navigation"
              className="hidden xl:flex items-center gap-space-xs"
            >
              {navLinks.map((link) => {
                const isActive = location.pathname === link.path;
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    className={`font-label-md text-label-md px-space-md py-space-sm rounded-xl transition-all ${
                      isActive
                        ? 'bg-surface-container text-primary font-semibold'
                        : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        {/* Right / End: Trilingual Selector & Authenticated User Pill */}
        <div className="flex items-center gap-space-sm sm:gap-space-md">
          {/* Language Selector Capsule (exact design preserved) */}
          <div className="relative flex items-center bg-surface-container-low rounded-xl px-2.5 py-1 sm:px-space-sm sm:py-space-xs border border-surface-variant/40">
            <span
              className="material-symbols-outlined text-on-surface-variant text-[18px] me-1 pointer-events-none"
              aria-hidden="true"
            >
              language
            </span>
            <select
              aria-label="Select Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="bg-transparent font-label-sm text-label-sm text-on-surface focus:outline-none cursor-pointer pe-1 text-xs sm:text-sm"
            >
              <option value="en">English</option>
              <option value="hi">हिंदी (Hindi)</option>
              <option value="ar">العربية (Arabic)</option>
            </select>
          </div>

          {/* Real User Pill & Avatar (Strictly shown only when logged in) */}
          {isAuthenticated && user ? (
            <div className="flex items-center gap-space-xs sm:gap-space-sm">
              <button
                type="button"
                onClick={() => navigate('/onboarding?mode=edit')}
                title="Edit Nutritional Profile in Onboarding"
                className="hidden sm:flex items-center gap-space-xs px-space-md py-space-xs rounded-full bg-surface-container-low hover:bg-surface-container border border-surface-variant/40 transition-colors text-start cursor-pointer"
              >
                <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-on-surface font-semibold truncate max-w-[140px] md:max-w-[180px]">
                    {user.name}
                  </span>
                  {user.condition && (
                    <span className="font-label-sm text-[11px] leading-[14px] text-on-surface-variant truncate max-w-[140px] md:max-w-[180px]">
                      {user.condition}
                    </span>
                  )}
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigate('/onboarding?mode=edit')}
                title={`${user.name} - Edit Profile`}
                className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center font-bold text-[12px] ring-2 ring-primary-fixed shadow-sm hover:ring-primary transition-all shrink-0 cursor-pointer select-none"
              >
                {userInitials}
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="font-label-sm text-label-sm text-primary hover:text-primary-container font-semibold px-2.5 py-1 rounded-lg hover:bg-surface-container-low transition-colors"
            >
              {t('auth.logIn')}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
};
