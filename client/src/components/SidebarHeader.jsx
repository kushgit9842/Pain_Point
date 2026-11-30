import React from 'react'
import { Sun, Moon, ArrowLeft, SlidersHorizontal, ChevronRight, Share2 } from 'lucide-react'
import { VENUE_TYPES } from '../constants/searchOptions'
import { PERSON_COLORS } from '../constants/people'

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
  summary,
  activeCount = 0,
  onOpenFilters,
  compact = false,
  hideFilters = false,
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

  if (compact) {
    const iconBtn = {
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: 40, height: 40, padding: 0, borderRadius: '50%', flexShrink: 0,
      background: 'none', border: `1px solid ${border}`, cursor: 'pointer', color: text,
    };
    const names = [location1, location2, ...extraLocations];
    return (
      <div className="mm-tap" style={{ padding: '0 16px 10px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <h2 style={{ margin: 0, flex: 1, minWidth: 0, fontSize: 18, fontWeight: 700, color: text, letterSpacing: '-0.02em', lineHeight: 1.2 }}>
            {loading ? `Finding ${plural}…` : `${totalResults} ${totalResults === 1 ? (venue?.label.toLowerCase() || 'place') : plural} halfway`}
          </h2>
          <button type="button" onClick={onToggle} aria-label="New search" title="New search" style={iconBtn}><ArrowLeft size={18} /></button>
          {onShare && <button type="button" onClick={onShare} aria-label="Share these results" title="Share" style={iconBtn}><Share2 size={17} /></button>}
          <button type="button" onClick={onToggleDark} aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'} style={iconBtn}>
            {isDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: 8 }}>
          {names.map((n, i) => (
            <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              {marker('ABCD'[i], PERSON_COLORS[i])}
              <span style={{ fontSize: 12.5, fontWeight: 600, color: text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 120 }}>
                {shortName(n) || `Location ${'ABCD'[i]}`}
              </span>
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={onOpenFilters}
          aria-haspopup="dialog"
          style={{
            marginTop: 10, width: '100%', display: 'flex', alignItems: 'center', gap: 10,
            padding: '10px 12px', borderRadius: 12, cursor: 'pointer', textAlign: 'left',
            background: isDark ? '#111321' : '#f8fafc', border: `1px solid ${border}`, color: text, minHeight: 44,
          }}
        >
          <SlidersHorizontal size={16} style={{ color: accent, flexShrink: 0 }} />
          <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Filters and sort
            {activeCount > 0 && (
              <span style={{ marginLeft: 8, padding: '1px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: '#2563eb', color: '#fff' }}>{activeCount}</span>
            )}
            <span style={{ fontWeight: 400, color: muted }}>{' · '}{summary}</span>
          </span>
          <ChevronRight size={16} style={{ color: muted, flexShrink: 0 }} />
        </button>
      </div>
    );
  }

  return (
    <div className="mm-tap" style={{ padding: '16px 20px 14px', borderBottom: `1px solid ${border}` }}>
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
          {marker('A', PERSON_COLORS[0])}
          <span style={{ fontSize: 13, fontWeight: 600, color: text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {shortName(location1) || 'Location A'}
          </span>
          <span style={{ fontSize: 12, color: muted }}>(Person A)</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          {marker('B', PERSON_COLORS[1])}
          <span style={{ fontSize: 13, fontWeight: 600, color: text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {shortName(location2) || 'Location B'}
          </span>
          <span style={{ fontSize: 12, color: muted }}>(Person B)</span>
        </div>
        {extraLocations.map((loc, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            {marker('CD'[i], PERSON_COLORS[2 + i])}
            <span style={{ fontSize: 13, fontWeight: 600, color: text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {shortName(loc)}
            </span>
            <span style={{ fontSize: 12, color: muted }}>(Person {'CD'[i]})</span>
          </div>
        ))}
      </div>

      {!hideFilters && (
        <>
        {/* Opens the Refine and sort panel */}
        <button
          type="button"
          onClick={onOpenFilters}
          aria-haspopup="dialog"
          style={{
            marginTop: 14, width: '100%', display: 'flex', alignItems: 'center', gap: 10,
            padding: '10px 12px', borderRadius: 12, cursor: 'pointer', textAlign: 'left',
            background: isDark ? '#111321' : '#f8fafc', border: `1px solid ${border}`, color: text,
          }}
        >
          <SlidersHorizontal size={16} style={{ color: accent, flexShrink: 0 }} />
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 13.5, fontWeight: 700 }}>
              Filters and sort
              {activeCount > 0 && (
                <span style={{
                  marginLeft: 8, padding: '1px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700,
                  background: '#2563eb', color: '#fff',
                }}>
                  {activeCount}
                </span>
              )}
            </span>
            <span style={{ fontSize: 12, color: muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {summary}
            </span>
          </span>
          <ChevronRight size={16} style={{ color: muted, flexShrink: 0 }} />
        </button>
        </>
      )}
    </div>
  );
};

export default SidebarHeader;
