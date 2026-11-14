import React from 'react';
import { Header } from './Header';
import { Footer } from './Footer';
import { AmbientBackground } from './AmbientBackground';

export interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  return (
    <div className="min-h-screen flex flex-col bg-surface-container-lowest font-body-md text-on-surface antialiased relative selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* Ambient background blur halos */}
      <AmbientBackground />

      {/* Sticky top clinical header */}
      <Header />

      {/* Main page content area with fixed header offset */}
      <main className="w-full pt-20 flex-1 flex flex-col">
        {children}
      </main>

      {/* Bottom disclaimer footer */}
      <Footer />
    </div>
  );
};

