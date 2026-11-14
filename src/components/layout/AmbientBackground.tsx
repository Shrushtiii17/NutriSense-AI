import React from 'react';

export const AmbientBackground: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 overflow-hidden pointer-events-none -z-10 select-none"
    >
      <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[680px] h-[360px] bg-primary-fixed/20 rounded-full blur-3xl opacity-80" />
      <div className="absolute top-1/3 -right-28 w-[420px] h-[420px] bg-secondary-fixed/20 rounded-full blur-3xl opacity-75" />
      <div className="absolute -bottom-24 right-1/4 w-[420px] h-[280px] bg-surface-container-high/60 rounded-full blur-2xl opacity-70" />
    </div>
  );
};

