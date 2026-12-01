import React from 'react';

// The Midway mark: a navy badge with a white M whose two sides meet in the middle, and
// an amber dot for the meeting point. Keep it in sync with public/favicon.svg.
export const LogoMark = ({ size = 30 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <rect width="64" height="64" rx="15" fill="#1E3A8A" />
    <path d="M17 46V20.5L32 36.5L47 20.5V46" fill="none" stroke="#FFFFFF" strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="32" cy="48" r="3.6" fill="#F59E0B" />
  </svg>
);

const Logo = ({ size = 30, className = '' }) => (
  <span className={`mm-logo ${className}`}>
    <LogoMark size={size} />
    <span className="mm-logo-word">Midway</span>
  </span>
);

export default Logo;
