import { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../auth/session';

// Address suggestions for one input box.
// It waits for a pause in typing, ignores answers that arrive after newer typing, and says
// whether it is still loading, failed, or found nothing, so the box can tell the person.
export default function useAddressSuggestions(delay = 400) {
  const [options, setOptions] = useState([]);
  const [status, setStatus] = useState('idle'); // idle | loading | ok | error
  const latest = useRef(0);
  const timer = useRef(null);

  // Ask now (no waiting)
  const load = useCallback(async (text) => {
    const mine = ++latest.current;
    if (!text || text.trim().length < 3) {
      setOptions([]);
      setStatus('idle');
      return;
    }
    setStatus('loading');
    try {
      const res = await fetch(`${API_BASE_URL}/api/autocomplete?input=${encodeURIComponent(text.trim())}`);
      if (mine !== latest.current) return; // newer typing has replaced this
      if (!res.ok) throw new Error(`status ${res.status}`);
      const json = await res.json();
      if (mine !== latest.current) return;
      setOptions(Array.isArray(json.predictions) ? json.predictions : []);
      setStatus('ok');
    } catch {
      if (mine === latest.current) {
        setOptions([]);
        setStatus('error');
      }
    }
  }, []);

  // Ask after a short pause in typing
  const request = useCallback((text) => {
    clearTimeout(timer.current);
    latest.current += 1; // anything still on its way is now out of date
    if (!text || text.trim().length < 3) {
      setOptions([]);
      setStatus('idle');
      return;
    }
    setStatus('loading');
    timer.current = setTimeout(() => load(text), delay);
  }, [load, delay]);

  const reset = useCallback(() => {
    clearTimeout(timer.current);
    latest.current += 1;
    setOptions([]);
    setStatus('idle');
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return { options, status, request, load, reset };
}
