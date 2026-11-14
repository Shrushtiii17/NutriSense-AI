import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import i18n from '../i18n';
import { useAuth } from './AuthContext';
import { getProfile } from '../services/profile';

export type LanguageCode = 'en' | 'hi' | 'ar';

export interface LanguageContextType {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  dir: 'ltr' | 'rtl';
}

const STORAGE_KEY = 'nutrisense_language';

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

function detectInitialLanguage(): LanguageCode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'en' || stored === 'hi' || stored === 'ar') {
      return stored;
    }
  } catch {
    // fallback to browser
  }

  if (typeof navigator !== 'undefined') {
    const browserLang = (navigator.language || '').toLowerCase();
    if (browserLang.startsWith('hi')) return 'hi';
    if (browserLang.startsWith('ar')) return 'ar';
  }

  return 'en';
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  let user: { id: string } | null = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const auth = useAuth();
    user = auth.user;
  } catch {
    // AuthContext may not be ready or available above
  }
  const [language, setLanguageState] = useState<LanguageCode>(detectInitialLanguage);

  // Sync language with user's saved profile if logged in
  useEffect(() => {
    if (user?.id) {
      const profile = getProfile(user.id);
      if (
        profile?.preferredLanguage &&
        (profile.preferredLanguage === 'en' ||
          profile.preferredLanguage === 'hi' ||
          profile.preferredLanguage === 'ar')
      ) {
        setLanguageState(profile.preferredLanguage as LanguageCode);
      }
    }
  }, [user]);

  const dir: 'ltr' | 'rtl' = language === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // storage unavailable
    }

    i18n.changeLanguage(language);

    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
      document.documentElement.dir = dir;
    }
  }, [language, dir]);

  const setLanguage = useCallback((lang: LanguageCode) => {
    setLanguageState(lang);
  }, []);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, dir }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
