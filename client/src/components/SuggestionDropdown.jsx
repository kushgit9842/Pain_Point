import React from 'react';
import { MapPin } from 'lucide-react';

/* ── dropdown components borrowed from location-selector ── */
const SuggestionItem = ({ s, onSelect, isHighlighted, onHover, isDark }) => {
  const main = s.structured_formatting?.main_text || s.description.split(',')[0];
  const secondary = s.structured_formatting?.secondary_text || s.description.split(',').slice(1).join(',').trim();
  const highlightedBg = isDark ? '#2e334a' : '#f3f3f3';
  const defaultBg = 'transparent';
  return (
    <li
      className="flex items-center transition-colors dash-suggestion-item"
      style={{ padding: '12px 20px', cursor: 'pointer', backgroundColor: isHighlighted ? highlightedBg : defaultBg, display: 'flex', gap: '16px' }}
      onMouseDown={(e) => { e.preventDefault(); onSelect(s); }}
      onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = highlightedBg; onHover(); }}
      onMouseLeave={(e) => { if (!isHighlighted) e.currentTarget.style.backgroundColor = defaultBg; }}
    >
      <div
        className="flex-shrink-0 flex items-center justify-center rounded-full"
        style={{ width: 40, height: 40, backgroundColor: isDark ? '#222538' : '#e8e8e8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, borderRadius: '9999px' }}
      >
        <MapPin size={18} color={isDark ? '#3b82f6' : '#000'} />
      </div>
      <div className="flex flex-col flex-1 min-w-0" style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, textAlign: 'left' }}>
        <span className="truncate" style={{ fontSize: 15, fontWeight: 700, color: isDark ? '#fff' : '#000', lineHeight: 1.3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{main}</span>
        {secondary && (
          <span className="truncate" style={{ fontSize: 13, fontWeight: 400, color: isDark ? '#94a3b8' : '#6b6b6b', lineHeight: 1.3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{secondary}</span>
        )}
      </div>
    </li>
  );
};

const MESSAGES = {
  loading: 'Searching…',
  error: 'Suggestions are not available right now. You can still type the full address and search.',
  ok: 'No matching places. You can still search with what you typed.',
};

const SuggestionDropdown = ({ options, status = 'ok', onSelect, highlightedIndex, setHighlightedIndex, isDark }) => {
  const message = options.length === 0 ? MESSAGES[status] : null;
  if (options.length === 0 && !message) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: 0, right: 0, top: '100%',
        marginTop: 4,
        backgroundColor: isDark ? '#111321' : '#fff',
        borderRadius: 16,
        boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.5)' : '0 4px 16px rgba(0,0,0,0.14)',
        zIndex: 50,
        maxHeight: 340,
        overflowY: 'auto',
        border: isDark ? '1px solid #1e293b' : 'none',
      }}
    >
      {message && (
        <div role="status" style={{ padding: '14px 20px', fontSize: 14, lineHeight: 1.4, color: isDark ? '#94a3b8' : '#6b6b6b', textAlign: 'left' }}>
          {message}
        </div>
      )}
      <ul style={{ padding: options.length ? '4px 0' : 0, margin: 0, listStyle: 'none' }}>
        {options.map((s, i) => (
          <SuggestionItem
            key={i}
            s={s}
            onSelect={onSelect}
            isHighlighted={i === highlightedIndex}
            onHover={() => setHighlightedIndex(i)}
            isDark={isDark}
          />
        ))}
      </ul>
    </div>
  );
};

/* ── Custom Calendar Popup ── */

export default SuggestionDropdown;
