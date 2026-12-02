import React, { useState, useRef, useEffect } from 'react';
import { MapPin, X } from 'lucide-react';
import SuggestionDropdown from './SuggestionDropdown';
import useAddressSuggestions from '../hooks/useAddressSuggestions';

// One location input with its own address suggestions.
// `value` is the text in the box; `onSelect` is called with the chosen address.
const LocationField = ({ id, label, value, onTextChange, onSelect, onRemove, error, isDark }) => {
  const { options, status, request, reset } = useAddressSuggestions();
  const [focused, setFocused] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const wrapRef = useRef(null);

  useEffect(() => {
    const close = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setFocused(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  useEffect(() => { setHighlighted(-1); }, [options]);

  const choose = (s) => {
    onSelect(s.description);
    reset();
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
            request(e.target.value);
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
          status={status}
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
