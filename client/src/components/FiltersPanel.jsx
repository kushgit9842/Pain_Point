import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import SidebarFilters from './SidebarFilters';
import ResultsControls from './ResultsControls';
import { VENUE_TYPES, TRAVEL_MODES, CUSTOM_TYPE } from '../constants/searchOptions';

// Pop-up panel that sits over the results list. It holds everything that changes
// the search (place type, travel mode, distance or time) and how results are
// sorted and filtered, so the sidebar can stay focused on the venue cards.
const FiltersPanel = ({
  isDark,
  onClose,
  loading,
  resultCount,
  placeType,
  searchQuery = '',
  onApplyCustomSearch,
  onPlaceTypeChange,
  travelMode,
  onTravelModeChange,
  searchMode,
  onSearchModeChange,
  searchRadius,
  onSearchRadiusChange,
  timeDifferenceMargin,
  onTimeDifferenceMarginChange,
  showResultControls,
  priceAvailable,
  sortBy,
  onSortChange,
}) => {
  const text = isDark ? '#f8fafc' : '#0f172a';
  const muted = isDark ? '#94a3b8' : '#64748b';
  const border = isDark ? '#1e293b' : '#e2e8f0';
  const accent = isDark ? '#60a5fa' : '#2563eb';
  const bg = isDark ? '#0c0e17' : '#ffffff';

  // "Something else": a text box that searches when you press Search or Enter
  const [customOpen, setCustomOpen] = useState(placeType === 'custom');
  const [draft, setDraft] = useState(searchQuery);
  const canApply = draft.trim().length >= 2;
  const applyCustom = () => { if (canApply) onApplyCustomSearch?.(draft.trim()); };

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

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
    border: `1.5px solid ${active ? accent : border}`,
    background: active ? (isDark ? '#172554' : '#eff6ff') : 'transparent',
    color: active ? (isDark ? '#93c5fd' : '#1d4ed8') : (isDark ? '#cbd5e1' : '#475569'),
  });

  const label = {
    margin: '0 0 8px',
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: muted,
  };

  return (
    <div
      role="dialog"
      className="mm-tap"
      aria-label="Refine and sort"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 5,
        background: bg,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
      }}
    >
      {/* Title row */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '12px 20px', borderBottom: `1px solid ${border}`,
      }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: text }}>Refine and sort</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close filters"
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 30, height: 30, padding: 0, borderRadius: '50%',
            background: 'none', border: `1px solid ${border}`, cursor: 'pointer', color: text,
          }}
        >
          <X size={16} />
        </button>
      </div>

      {/* Scrollable controls */}
      <div style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
        <div style={{ padding: '16px 20px 4px' }}>
          <p style={label}>Looking for</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="radiogroup" aria-label="Place type">
            {VENUE_TYPES.map(({ id, label: name, Icon }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={placeType === id}
                onClick={() => placeType !== id && onPlaceTypeChange(id)}
                style={chip(placeType === id)}
              >
                <Icon size={14} /> {name}
              </button>
            ))}
            <button
              type="button"
              role="radio"
              aria-checked={placeType === 'custom'}
              onClick={() => setCustomOpen(true)}
              style={chip(placeType === 'custom')}
            >
              <CUSTOM_TYPE.Icon size={14} /> {CUSTOM_TYPE.label}…
            </button>
          </div>

          {customOpen && (
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <input
                type="text"
                aria-label="What are you looking for?"
                maxLength={80}
                autoFocus
                placeholder="e.g. vegan food, dentist"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') applyCustom(); }}
                style={{
                  flex: 1, minWidth: 0, padding: '10px 12px', fontSize: 14, fontFamily: 'inherit',
                  color: text, background: isDark ? '#111321' : '#fff',
                  border: `1.5px solid ${border}`, borderRadius: 10, outline: 'none',
                }}
              />
              <button
                type="button"
                onClick={applyCustom}
                disabled={!canApply}
                style={{
                  padding: '0 16px', borderRadius: 10, border: 'none', fontSize: 14, fontWeight: 700,
                  color: '#fff', background: '#2563eb', cursor: canApply ? 'pointer' : 'not-allowed',
                  opacity: canApply ? 1 : 0.5,
                }}
              >
                Search
              </button>
            </div>
          )}

          <p style={{ ...label, marginTop: 16 }}>Travelling by</p>
          <div style={{ display: 'flex', gap: 6, paddingBottom: 12 }} role="radiogroup" aria-label="Travel mode">
            {TRAVEL_MODES.map(({ id, label: name, Icon }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={travelMode === id}
                onClick={() => travelMode !== id && onTravelModeChange(id)}
                style={chip(travelMode === id)}
              >
                <Icon size={14} /> {name}
              </button>
            ))}
          </div>
        </div>

        <SidebarFilters
          searchMode={searchMode}
          onSearchModeChange={onSearchModeChange}
          searchRadius={searchRadius}
          onSearchRadiusChange={onSearchRadiusChange}
          timeDifferenceMargin={timeDifferenceMargin}
          onTimeDifferenceMarginChange={onTimeDifferenceMarginChange}
          isDark={isDark}
        />

        {showResultControls && (
          <ResultsControls
            sortBy={sortBy}
            onSortChange={onSortChange}
            isDark={isDark}
            priceAvailable={priceAvailable}
          />
        )}
      </div>

      {/* Footer */}
      <div style={{ padding: '12px 20px', borderTop: `1px solid ${border}`, background: bg }}>
        <button
          type="button"
          onClick={onClose}
          style={{
            width: '100%', padding: '12px 16px', borderRadius: 12, border: 'none',
            background: '#2563eb', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer',
          }}
        >
          {loading ? 'Searching…' : `Show ${resultCount} ${resultCount === 1 ? 'place' : 'places'}`}
        </button>
      </div>
    </div>
  );
};

export default FiltersPanel;
