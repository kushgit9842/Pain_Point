import React, { useState, useRef, useEffect, useCallback } from 'react';
import { MapPin, X } from 'lucide-react';
import SuggestionDropdown from './SuggestionDropdown';

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8080";

// One location input with its own address suggestions.
// `value` is the text in the box; `onSelect` is called with the chosen address.
const LocationField = ({ id, label, value, onTextChange, onSelect, onRemove, error, isDark }) => {
  const [options, setOptions] = useState([]);
  const [focused, setFocused] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const wrapRef = useRef(null);
  const timer = useRef(null);

  const fetchSuggestions = useCallback(async (text) => {
    if (!text || text.trim().length < 3) { setOptions([]); return; }
    try {
      const res = await fetch(`${API_BASE_URL}/api/autocomplete?input=${encodeURIComponent(text)}`);
      if (res.ok) {
        const json = await res.json();
        setOptions(json.predictions || []);
      }
    } catch (e) {
      console.error('Autocomplete error:', e);
    }
  }, []);

  useEffect(() => {
    const close = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setFocused(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { setHighlighted(-1); }, [options]);

  const choose = (s) => {
    onSelect(s.description);
    setOptions([]);
    setFocused(false);
  };

  const onKeyDown = (e) => {
    if (!options.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setHighlighted((p) => (p < options.length - 1 ? p + 1 : 0)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHighlighted((p) => (p > 0 ? p - 1 : options.length - 1)); }
    else if (e.key === 'Enter' && highlighted >= 0) { e.preventDefault(); choose(options[highlighted]); }
    else if (e.key === 'Escape') setFocused(false);
  };

  return (
    <div className={`dash-field ${error ? 'error' : ''}`} ref={wrapRef}>
      <MapPin className="dash-field-icon" size={18} />
      <div className="dash-field-body">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          type="text"
          autoComplete="off"
          placeholder="Their address, area or city"
          value={value}
          onChange={(e) => {
            onTextChange(e.target.value);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => fetchSuggestions(e.target.value), 400);
          }}
          onFocus={() => setFocused(true)}
          onKeyDown={onKeyDown}
        />
      </div>
      <button type="button" className="dash-search-clear" onClick={onRemove} title={`Remove ${label}`} aria-label={`Remove ${label}`}>
        <X size={16} />
      </button>
      {focused && (
        <SuggestionDropdown
          options={options}
          onSelect={choose}
          highlightedIndex={highlighted}
          setHighlightedIndex={setHighlighted}
          isDark={isDark}
        />
      )}
    </div>
  );
};

export default LocationField;
