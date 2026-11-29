import React from 'react';

const SegmentedControl = ({ options, selected, onChange, isDark, label = 'Optimize for' }) => {
  return (
    <div style={{ width: '100%' }}>
      {/* Section Label */}
      <p style={{
        fontSize: '12px',
        fontWeight: 700,
        color: isDark ? '#94a3b8' : '#595C5E',
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        marginBottom: '10px'
      }}>
        {label}
      </p>

      {/* Pill Toggle */}
      <div style={{
        display: 'inline-flex',
        background: isDark ? '#111321' : '#f1f5f9',
        borderRadius: '999px',
        padding: '4px',
        gap: '2px',
        border: isDark ? '1px solid #1e293b' : 'none'
      }}>
        {options.map((option) => {
          const active = selected === option.value;
          return (
            <button
              key={option.value}
              onClick={() => onChange(option.value)}
              type="button"
              style={{
                padding: '8px 20px',
                borderRadius: '999px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: active ? 700 : 500,
                color: active ? (isDark ? '#60a5fa' : '#2563eb') : (isDark ? '#64748b' : '#64748b'),
                background: active ? (isDark ? '#1a1c2e' : '#ffffff') : 'transparent',
                boxShadow: active ? (isDark ? '0 1px 4px rgba(0,0,0,0.3)' : '0 1px 4px rgba(0,0,0,0.12)') : 'none',
                transition: 'all 0.2s ease'
              }}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default SegmentedControl;
