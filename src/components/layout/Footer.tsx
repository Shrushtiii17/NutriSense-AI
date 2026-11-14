import React from 'react';
import { useTranslation } from 'react-i18next';

export const Footer: React.FC = () => {
  const { t } = useTranslation();

  return (
    <footer className="w-full bg-surface-container-low py-space-lg border-t border-surface-variant/30 mt-auto">
      <div className="max-w-7xl mx-auto px-gutter flex flex-col sm:flex-row items-center justify-between gap-space-sm text-center sm:text-start">
        <div className="flex items-center gap-space-xs text-on-surface-variant">
          <span
            className="material-symbols-outlined text-primary text-[18px] shrink-0"
            aria-hidden="true"
          >
            info
          </span>
          <p className="font-body-sm text-[13px] leading-relaxed text-on-surface-variant">
            {t('common.advisoryText')}
          </p>
        </div>
        <div className="shrink-0">
          <span className="font-label-sm text-[12px] text-on-surface-variant/80">
            {t('common.appName')}
          </span>
        </div>
      </div>
    </footer>
  );
};
