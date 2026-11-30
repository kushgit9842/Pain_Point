import React from 'react'
import { Sun, Moon, ArrowLeft, SlidersHorizontal, ChevronDown, ChevronUp, Share2 } from 'lucide-react'
import { VENUE_TYPES, TRAVEL_MODES } from '../constants/searchOptions'

const shortName = (value) => (value || '').split(',')[0].trim();

const SidebarHeader = ({
  totalResults,
  onToggle,
  isDark,
  onToggleDark,
  loading,
  location1,
  location2,
  placeType,
  onPlaceTypeChange,
  travelMode,
  onTravelModeChange,
  collapsed,
  onToggleCollapsed,
  summary,
  onShare,
  extraLocations = [],
}) => {
  const text = isDark ? '#f8fafc' : '#0f172a';
  const muted = isDark ? '#94a3b8' : '#64748b';
  const border = isDark ? '#1e293b' : '#e2e8f0';
  const accent = isDark ? '#60a5fa' : '#2563eb';
  const venue = VENUE_TYPES.find((v) => v.id === placeType);
  const plural = venue?.plural || 'places';

  const marker = (letter, color) => (
    <span
      aria-hidden="true"
      style={{
        width: 22, height: 22, borderRadius: '50%', background: color, color: '#fff',
        fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center',
        justifyContent: 'center', flexShrink: 0, border: '2px solid #fff',
        boxShadow: '0 0 0 1px ' + color,
      }}
    >
      {letter}
    </span>
  );

  const chip = (active) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '7px 12px',
    borderRadius: 999,
    fontSize: 13,
    fontWeight: 600,
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    flexShrink: 0,
    border: `1.5px solid ${active ? accent : border}`,
    background: active ? (isDark ? '#172554' : '#eff6ff') : 'transparent',
    color: active ? (isDark ? '#93c5fd' : '#1d4ed8') : (isDark ? '#cbd5e1' : '#475569'),
  });

  return (
    <div style={{ padding: '16px 20px 14px', borderBottom: `1px solid ${border}` }}>
      {/* Top row: back + theme */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <button
          type="button"
          onClick={onToggle}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px 6px 6px',
            background: 'none', border: 'none', borderRadius: 8, cursor: 'pointer',
            fontSize: 13, fontWeight: 600, color: accent,
          }}
        >
          <ArrowLeft size={16} /> New search
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {onShare && (
          <button
            type="button"
            onClick={onShare}
            title="Copy a link to these results"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, height: 32, padding: '0 12px',
              borderRadius: 999, background: 'none', border: `1px solid ${border}`,
              cursor: 'pointer', color: text, fontSize: 13, fontWeight: 600,
            }}
          >
            <Share2 size={14} /> Share
          </button>
        )}
        <button
          type="button"
          onClick={onToggleDark}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Light mode' : 'Dark mode'}
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 32, height: 32, padding: 0, borderRadius: '50%',
            background: 'none', border: `1px solid ${border}`, cursor: 'pointer', color: text,
          }}
        >
          {isDark ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        </div>
      </div>

      {/* Title */}
      <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: text, letterSpacing: '-0.02em', lineHeight: 1.2 }}>
        {loading ? `Finding ${plural}…` : `${totalResults} ${totalResults === 1 ? (venue?.label.toLowerCase() || 'place') : plural} halfway`}
      </h2>

      {/* Who is A and B */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          {marker('A', '#2563eb')}
          <span style={{ fontSize: 13, fontWeight: 600, color: text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {shortName(location1) || 'Location A'}
          </span>
          <span style={{ fontSize: 12, color: muted }}>(Person A)</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          {marker('B', '#2563eb')}
          <span style={{ fontSize: 13, fontWeight: 600, color: text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {shortName(location2) || 'Location B'}
          </span>
          <span style={{ fontSize: 12, color: muted }}>(Person B)</span>
        </div>
        {extraLocations.map((loc, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            {marker('CD'[i], '#2563eb')}
            <span style={{ fontSize: 13, fontWeight: 600, color: text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {shortName(loc)}
            </span>
            <span style={{ fontSize: 12, color: muted }}>(Person {'CD'[i]})</span>
          </div>
        ))}
      </div>

      {/* Refine toggle + summary */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        aria-expanded={!collapsed}
        style={{
          marginTop: 14, width: '100%', display: 'flex', alignItems: 'center', gap: 8,
          padding: '9px 12px', borderRadius: 10, cursor: 'pointer', textAlign: 'left',
          background: isDark ? '#111321' : '#f8fafc', border: `1px solid ${border}`, color: text,
        }}
      >
        <SlidersHorizontal size={15} style={{ color: accent, flexShrink: 0 }} />
        <span style={{ flex: 1, fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {collapsed ? summary : 'Refine your search'}
        </span>
        <span style={{ fontSize: 12, fontWeight: 600, color: accent }}>{collapsed ? 'Change' : 'Hide'}</span>
        {collapsed ? <ChevronDown size={14} style={{ color: accent }} /> : <ChevronUp size={14} style={{ color: accent }} />}
      </button>

      {!collapsed && (
        <div>
        {/* Quick change: place type */}
        <p style={{ margin: '14px 0 6px', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: muted }}>
          Looking for
        </p>
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, scrollbarWidth: 'none', msOverflowStyle: 'none' }} role="radiogroup" aria-label="Place type">
          {VENUE_TYPES.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={placeType === id}
              onClick={() => placeType !== id && onPlaceTypeChange(id)}
              style={chip(placeType === id)}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
  
        {/* Quick change: travel mode */}
        <p style={{ margin: '10px 0 6px', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: muted }}>
          Travelling by
        </p>
        <div style={{ display: 'flex', gap: 6 }} role="radiogroup" aria-label="Travel mode">
          {TRAVEL_MODES.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={travelMode === id}
              onClick={() => travelMode !== id && onTravelModeChange(id)}
              style={chip(travelMode === id)}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
        </div>
      )}
    </div>
  );
};

export default SidebarHeader;
