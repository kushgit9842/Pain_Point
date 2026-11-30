import React from 'react';
import { ArrowUpDown } from 'lucide-react';
import { SORT_OPTIONS, isPriceSort } from '../utils/venueView';

// Sort control: price low to high, price high to low, or most reviewed.
const ResultsControls = ({ sortBy, onSortChange, isDark, priceAvailable = true }) => {
  const border = isDark ? '#2a2f45' : '#e2e8f0';
  const text = isDark ? '#e2e8f0' : '#334155';
  const muted = isDark ? '#94a3b8' : '#64748b';

  return (
    <div style={{
      padding: '12px 20px',
      borderBottom: `1px solid ${border}`,
      background: isDark ? '#0c0e17' : 'white',
    }}>
      <label
        htmlFor="venue-sort"
        style={{
          display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6,
          fontSize: 11, fontWeight: 700, color: muted, textTransform: 'uppercase', letterSpacing: '0.06em',
        }}
      >
        <ArrowUpDown size={13} /> Sort by
      </label>
      <select
        id="venue-sort"
        value={sortBy}
        onChange={(e) => onSortChange(e.target.value)}
        style={{
          width: '100%', padding: '9px 28px 9px 10px', fontSize: 13, fontWeight: 600, color: text,
          background: isDark ? '#111321' : '#fff', border: `1px solid ${border}`, borderRadius: 8,
          cursor: 'pointer', fontFamily: 'inherit',
        }}
      >
        {SORT_OPTIONS.map((o) => (
          <option key={o.id} value={o.id} disabled={isPriceSort(o.id) && !priceAvailable}>
            {o.label}
          </option>
        ))}
      </select>
      {!priceAvailable && (
        <p style={{ margin: '6px 0 0', fontSize: 12, lineHeight: 1.45, color: muted }}>
          Price details are not available for these places, so price sorting is off.
        </p>
      )}
      {priceAvailable && isPriceSort(sortBy) && (
        <p style={{ margin: '6px 0 0', fontSize: 12, lineHeight: 1.45, color: muted }}>
          Places without price details are listed last.
        </p>
      )}
    </div>
  );
};

export default ResultsControls;
