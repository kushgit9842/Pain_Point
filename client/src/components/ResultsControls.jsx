import React from 'react';
import { ArrowUpDown } from 'lucide-react';
import {
  SORT_OPTIONS, RATING_OPTIONS, PRICE_OPTIONS, countActiveFilters, DEFAULT_FILTERS,
} from '../utils/venueView';

const ResultsControls = ({ sortBy, onSortChange, filters, onFiltersChange, isDark }) => {
  const border = isDark ? '#2a2f45' : '#e2e8f0';
  const text = isDark ? '#e2e8f0' : '#334155';
  const muted = isDark ? '#94a3b8' : '#64748b';
  const accent = isDark ? '#60a5fa' : '#2563eb';
  const active = countActiveFilters(filters);

  const select = {
    padding: '6px 28px 6px 10px',
    fontSize: 12.5,
    fontWeight: 600,
    color: text,
    background: isDark ? '#111321' : '#fff',
    border: `1px solid ${border}`,
    borderRadius: 8,
    cursor: 'pointer',
    fontFamily: 'inherit',
    maxWidth: '100%',
  };

  const toggle = (on) => ({
    padding: '6px 12px',
    fontSize: 12.5,
    fontWeight: 600,
    borderRadius: 999,
    cursor: 'pointer',
    fontFamily: 'inherit',
    border: `1.5px solid ${on ? accent : border}`,
    background: on ? (isDark ? '#172554' : '#eff6ff') : 'transparent',
    color: on ? (isDark ? '#93c5fd' : '#1d4ed8') : text,
  });

  return (
    <div style={{
      padding: '10px 16px 10px 22px',
      borderBottom: `1px solid ${border}`,
      background: isDark ? '#0c0e17' : 'white',
      display: 'flex',
      flexDirection: 'column',
      gap: 8,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <ArrowUpDown size={14} style={{ color: muted, flexShrink: 0 }} />
        <label htmlFor="venue-sort" style={{ fontSize: 12, fontWeight: 700, color: muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          Sort
        </label>
        <select id="venue-sort" value={sortBy} onChange={(e) => onSortChange(e.target.value)} style={select}>
          {SORT_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        {active > 0 && (
          <button
            type="button"
            onClick={() => onFiltersChange(DEFAULT_FILTERS)}
            style={{ marginLeft: 'auto', whiteSpace: 'nowrap', background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: accent }}
          >
            Clear filters ({active})
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button
          type="button"
          aria-pressed={filters.hideClosed}
          onClick={() => onFiltersChange({ ...filters, hideClosed: !filters.hideClosed })}
          style={toggle(filters.hideClosed)}
        >
          Hide closed
        </button>
        <select
          aria-label="Minimum rating"
          value={filters.minRating}
          onChange={(e) => onFiltersChange({ ...filters, minRating: Number(e.target.value) })}
          style={select}
        >
          {RATING_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <select
          aria-label="Maximum price"
          value={filters.maxPrice}
          onChange={(e) => onFiltersChange({ ...filters, maxPrice: Number(e.target.value) })}
          style={select}
        >
          {PRICE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
    </div>
  );
};

export default ResultsControls;
