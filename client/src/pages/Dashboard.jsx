import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import AccountMenu from '../auth/AccountMenu';
import {
  ArrowRightLeft, CalendarDays, ChevronDown, ArrowRight, Search,
  Clock, SlidersHorizontal, Navigation, MapPin, X, Sun, Moon, LocateFixed, Loader2, Plus
} from 'lucide-react';
import { VENUE_TYPES, TRAVEL_MODES, CUSTOM_TYPE } from '../constants/searchOptions';
import SuggestionDropdown from '../components/SuggestionDropdown';
import useTheme from '../hooks/useTheme';
import useDocumentTitle from '../hooks/useDocumentTitle';
import LocationField from '../components/LocationField';
import { SITE } from '../constants/site';
import { track } from '../utils/analytics';
import './dashboard.css';

const CalendarPopup = ({ date, setDate, timeHour, setTimeHour, timeMin, setTimeMin, amPm, setAmPm, onClose }) => {
  const [currentMonth, setCurrentMonth] = useState(date);
  
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();
  
  const days = [];
  for (let i = 0; i < firstDay; i++) {
    days.push({ day: prevMonthDays - firstDay + i + 1, isPrev: true });
  }
  for (let i = 1; i <= daysInMonth; i++) {
    days.push({ day: i, isCurrent: true, isSelected: i === date.getDate() && month === date.getMonth() && year === date.getFullYear() });
  }
  
  const remaining = 42 - days.length;
  for (let i = 1; i <= remaining; i++) {
    days.push({ day: i, isNext: true });
  }

  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  
  return (
    <div className="dash-cal-popup" onClick={e => e.stopPropagation()}>
      <div className="dash-cal-header">
        <div className="dash-cal-title">{monthNames[month]} {year}</div>
        <div className="dash-cal-nav">
           <button onClick={() => setCurrentMonth(new Date(year, month - 1, 1))}>{'<'}</button>
           <button onClick={() => setCurrentMonth(new Date(year, month + 1, 1))}>{'>'}</button>
        </div>
      </div>
      
      <div className="dash-cal-weekdays">
         {['S','M','T','W','T','F','S'].map((d,i) => <span key={i}>{d}</span>)}
      </div>
      
      <div className="dash-cal-grid">
         {days.map((d, i) => (
           <button 
             key={i} 
             className={`dash-cal-day ${d.isPrev||d.isNext ? 'faded' : ''} ${d.isSelected ? 'selected' : ''}`}
             onClick={() => { if(d.isCurrent) setDate(new Date(year, month, d.day)) }}
           >
             {d.day}
           </button>
         ))}
      </div>
      
      <div className="dash-cal-footer">
        <div className="dash-cal-time-wrap">
          <span className="dash-cal-time-label">TIME</span>
          <input className="dash-cal-time-input" value={timeHour} onChange={e => setTimeHour(e.target.value)} />
          <span style={{margin:'0 2px', fontWeight: 700}}>:</span>
          <input className="dash-cal-time-input" value={timeMin} onChange={e => setTimeMin(e.target.value)} />
          
          <div className="dash-cal-ampm">
            <button className={amPm==='AM'?'active':''} onClick={()=>setAmPm('AM')}>AM</button>
            <button className={amPm==='PM'?'active':''} onClick={()=>setAmPm('PM')}>PM</button>
          </div>
        </div>
        
        <div className="dash-cal-actions">
           
           <button className="dash-cal-set" onClick={onClose}>SET</button>
        </div>
      </div>
    </div>
  )
}

// The last few searches, kept on this device so people can repeat them in one tap
const RECENT_KEY = 'midway-recent-searches';
const readRecent = () => {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(list) ? list.slice(0, 3) : [];
  } catch {
    return [];
  }
};
const saveRecent = (entry) => {
  try {
    const same = (r) => r.loc1 === entry.loc1 && r.loc2 === entry.loc2 && r.placeType === entry.placeType && (r.q || '') === (entry.q || '');
    const list = [entry, ...readRecent().filter((r) => !same(r))].slice(0, 3);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch { /* private mode: nothing is remembered */ }
};
const shortPlace = (value) => String(value || '').split(',')[0].trim();

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8080";

const Dashboard = () => {
  const navigate = useNavigate();
  const { config: authConfig } = useAuth();
  const location = useLocation();

  const stateLoc1 = location.state?.loc1 || new URLSearchParams(location.search).get('loc1') || '';
  const stateLoc2 = location.state?.loc2 || new URLSearchParams(location.search).get('loc2') || '';

  const [travelMode, setTravelMode] = useState(location.state?.travelMode || new URLSearchParams(location.search).get('travelMode') || 'driving');
  const [placeType, setPlaceType] = useState(location.state?.placeType || new URLSearchParams(location.search).get('placeType') || 'restaurant');
  // What the person typed when they chose "Something else"
  const [customQuery, setCustomQuery] = useState(location.state?.searchQuery || new URLSearchParams(location.search).get('q') || '');
  const [showError, setShowError] = useState(false);
  const [recent, setRecent] = useState(readRecent);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState('');
  // Up to two more people (C and D), from a shared link or when coming back from the results
  const [extras, setExtras] = useState(() => {
    const q = new URLSearchParams(location.search);
    const list = Array.isArray(location.state?.extras) ? location.state.extras : [q.get('loc3'), q.get('loc4')];
    return list.filter(Boolean).slice(0, 2).map((v) => ({ query: v, loc: v }));
  });
  const [loc1, setLoc1] = useState(stateLoc1);
  const [loc2, setLoc2] = useState(stateLoc2);

  /* ── autocomplete state & logic ── */
  const [query1, setQuery1] = useState(stateLoc1);
  const [query2, setQuery2] = useState(stateLoc2);
  const [options1, setOptions1] = useState([]);
  const [options2, setOptions2] = useState([]);
  const [focused1, setFocused1] = useState(false);
  const [focused2, setFocused2] = useState(false);
  const [highlightedIndex1, setHighlightedIndex1] = useState(-1);
  const [highlightedIndex2, setHighlightedIndex2] = useState(-1);

  const { isDark, toggleTheme } = useTheme();
  useDocumentTitle('Midway: find the fairest place to meet up');

  const debounce1 = useRef(null);
  const debounce2 = useRef(null);
  const wrap1 = useRef(null);
  const wrap2 = useRef(null);
  const wrapSchedule = useRef(null);
  const input1Ref = useRef(null);
  const input2Ref = useRef(null);

  /* ── Calendar state ── */
  const [showCalendar, setShowCalendar] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(() => new Date());
  
  const [schedHour, setSchedHour] = useState(() => {
    let d = new Date(); d.setHours(d.getHours() + 1); 
    const h = d.getHours() % 12 || 12; 
    return String(h).padStart(2, '0');
  });
  
  const [schedMin, setSchedMin] = useState("00");
  
  const [schedAmPm, setSchedAmPm] = useState(() => {
    let d = new Date(); d.setHours(d.getHours() + 1); 
    return d.getHours() >= 12 ? 'PM' : 'AM';
  });

  const formatSchedule = () => {
    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const m = monthNames[scheduleDate.getMonth()];
    const d = scheduleDate.getDate();
    const y = scheduleDate.getFullYear();
    return `${m} ${d}, ${y} • ${schedHour}:${schedMin} ${schedAmPm}`;
  }

  const fetchSuggestions = useCallback(async (input, setOptions) => {
    if (!input || input.trim().length < 3) { setOptions([]); return; }
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/autocomplete?input=${encodeURIComponent(input)}`
      );
      if (res.ok) {
        const json = await res.json();
        setOptions(json.predictions || []);
      }
    } catch (e) {
      console.error('Autocomplete error:', e);
    }
  }, []);

  const onSearch1 = useCallback((val) => {
    setQuery1(val);
    clearTimeout(debounce1.current);
    debounce1.current = setTimeout(() => fetchSuggestions(val, setOptions1), 400);
  }, [fetchSuggestions]);

  const onSearch2 = useCallback((val) => {
    setQuery2(val);
    clearTimeout(debounce2.current);
    debounce2.current = setTimeout(() => fetchSuggestions(val, setOptions2), 400);
  }, [fetchSuggestions]);

  const select1 = useCallback((s) => { 
    setLoc1(s.description); 
    setQuery1(s.description); 
    setOptions1([]); 
    setFocused1(false); 
    input1Ref.current?.blur();
  }, []);
  
  const select2 = useCallback((s) => { 
    setLoc2(s.description); 
    setQuery2(s.description); 
    setOptions2([]); 
    setFocused2(false); 
    input2Ref.current?.blur();
  }, []);

  const handleClear1 = (e) => {
    e.stopPropagation();
    setQuery1('');
    setLoc1('');
    setOptions1([]);
    input1Ref.current?.focus();
  };

  const handleClear2 = (e) => {
    e.stopPropagation();
    setQuery2('');
    setLoc2('');
    setOptions2([]);
    input2Ref.current?.focus();
  };

  useEffect(() => { setHighlightedIndex1(-1); }, [options1]);
  useEffect(() => { setHighlightedIndex2(-1); }, [options2]);

  const handleKeyDown1 = (e) => {
    if (!options1.length) {
      if (e.key === 'Enter') handleFindMidway();
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setHighlightedIndex1((prev) => (prev < options1.length - 1 ? prev + 1 : 0)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHighlightedIndex1((prev) => (prev > 0 ? prev - 1 : options1.length - 1)); }
    else if (e.key === 'Enter' && highlightedIndex1 >= 0) { e.preventDefault(); select1(options1[highlightedIndex1]); }
    else if (e.key === 'Escape') setFocused1(false);
  };

  const handleKeyDown2 = (e) => {
    if (!options2.length) {
      if (e.key === 'Enter') handleFindMidway();
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setHighlightedIndex2((prev) => (prev < options2.length - 1 ? prev + 1 : 0)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHighlightedIndex2((prev) => (prev > 0 ? prev - 1 : options2.length - 1)); }
    else if (e.key === 'Enter' && highlightedIndex2 >= 0) { e.preventDefault(); select2(options2[highlightedIndex2]); }
    else if (e.key === 'Escape') setFocused2(false);
  };

  useEffect(() => {
    const handler = (e) => {
      if (wrap1.current && !wrap1.current.contains(e.target)) setFocused1(false);
      if (wrap2.current && !wrap2.current.contains(e.target)) setFocused2(false);
      if (wrapSchedule.current && !wrapSchedule.current.contains(e.target)) setShowCalendar(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);


  const handleFindMidway = () => {
    if (!loc1.trim() || !loc2.trim() || extras.some((e) => !e.loc.trim())) return;
    if (placeType === 'custom' && customQuery.trim().length < 2) return;

    const year = scheduleDate.getFullYear();
    const month = String(scheduleDate.getMonth() + 1).padStart(2, '0');
    const day = String(scheduleDate.getDate()).padStart(2, '0');
    const outDate = `${year}-${month}-${day}`;

    let h = parseInt(schedHour, 10) || 0;
    if (schedAmPm === 'PM' && h < 12) h += 12;
    if (schedAmPm === 'AM' && h === 12) h = 0;
    const outTime = `${String(h).padStart(2, '0')}:${String(schedMin).padStart(2, '0')}`;

    const params = new URLSearchParams({
      loc1: loc1.trim(),
      loc2: loc2.trim(),
      travelMode: travelMode,
      placeType: placeType,
      ...(placeType === 'custom' ? { q: customQuery.trim() } : {}),
      date: outDate,
      time: outTime
    });
    
    extras.forEach((e, i) => params.set(`loc${i + 3}`, e.loc.trim()));

    saveRecent({
      loc1: loc1.trim(),
      loc2: loc2.trim(),
      extras: extras.map((e) => e.loc.trim()),
      placeType,
      q: placeType === 'custom' ? customQuery.trim() : '',
      travelMode,
    });

    navigate(`/venues?${params.toString()}`);
  };

  const selectedVenue = VENUE_TYPES.find((v) => v.id === placeType);
  const selectedTravel = TRAVEL_MODES.find((t) => t.id === travelMode);
  const locationsFilled = loc1.trim() && loc2.trim() && extras.every((e) => e.loc.trim());
  const customOk = placeType !== 'custom' || customQuery.trim().length >= 2;
  const bothFilled = locationsFilled && customOk;
  const placeLabel = placeType === 'custom' ? (customQuery.trim() || 'matching') : selectedVenue?.label.toLowerCase();
  const placeNames = [query1, query2, ...extras.map((e) => e.query)].map((q) => q.split(',')[0]);
  const joinNames = (names) => names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

  const onFind = () => {
    if (!bothFilled) { setShowError(true); return; }
    setShowError(false);
    handleFindMidway();
  };

  const useMyLocation = () => {
    track('use_location');
    setLocateError('');
    if (!navigator.geolocation) {
      setLocateError('Your browser does not support location. Please type your address.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const res = await fetch(`${API_BASE_URL}/api/reverse_geocode?lat=${coords.latitude}&lng=${coords.longitude}`);
          const json = await res.json();
          if (!res.ok || !json.address) throw new Error(json.error || 'lookup failed');
          setQuery1(json.address); setLoc1(json.address); setOptions1([]); setShowError(false);
        } catch {
          setLocateError('We could not work out your address. Please type it instead.');
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        setLocateError(err.code === 1
          ? 'Location access was blocked. Allow it in your browser, or type your address.'
          : 'We could not get your location. Please type your address.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const applyRecent = (r) => {
    track('recent_search_used');
    setQuery1(r.loc1); setLoc1(r.loc1);
    setQuery2(r.loc2); setLoc2(r.loc2);
    setExtras((r.extras || []).slice(0, 2).map((v) => ({ query: v, loc: v })));
    setPlaceType(r.placeType || 'restaurant');
    setCustomQuery(r.q || '');
    if (r.travelMode) setTravelMode(r.travelMode);
    setOptions1([]); setOptions2([]); setShowError(false);
  };
  const recentLabel = (r) => (r.placeType === 'custom'
    ? `“${r.q}”`
    : (VENUE_TYPES.find((v) => v.id === r.placeType)?.label || ''));

  const tryExample = () => {
    track('try_example');
    const a = 'Indiranagar, Bengaluru, Karnataka, India';
    const b = 'Koramangala, Bengaluru, Karnataka, India';
    setQuery1(a); setLoc1(a); setQuery2(b); setLoc2(b);
    setOptions1([]); setOptions2([]); setShowError(false);
  };

  const steps = [
    { icon: MapPin, title: 'Add everyone\'s locations', desc: 'Type where each person is starting from. Add up to four people, or tap Use my location.' },
    { icon: SlidersHorizontal, title: 'Choose what and how', desc: 'Pick a cafe, restaurant, bar, park, gym, hotel and more, or type anything else. Then choose drive, walk or bike.' },
    { icon: Clock, title: 'Pick a fair spot', desc: 'We list places around the middle, with the travel time for each person.' },
  ];

  const scrollTo = (id) => (e) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="dashboard-page">
      {/* ─── Navbar ─── */}
      <nav className="dash-nav2">
        <a href="/dashboard" className="dash-logo">Midway</a>
        <div className="dash-nav2-right">
          <a href="#how" className="dash-nav-link" onClick={scrollTo('how')}>How it works</a>
          <a href="#picks" className="dash-nav-link" onClick={scrollTo('picks')}>Editor&apos;s picks</a>
          {authConfig.authEnabled && <a href="/pricing" className="dash-nav-link" onClick={(e) => { e.preventDefault(); navigate('/pricing'); }}>Pricing</a>}
          <AccountMenu />
          <button
            onClick={toggleTheme}
            className="dash-theme-btn"
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Light mode' : 'Dark mode'}
          >
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </nav>

      {/* ─── Hero + planner ─── */}
      <section className="dash-hero2">
        <h1>Find the fairest place to <span>meet up</span>.</h1>
        <p>Enter where everyone is starting. We suggest places that are about the same trip for each of you.</p>

        <div className="dash-plan">
          {/* Recent searches */}
          {recent.length > 0 && (
            <div className="dash-recent">
              <span className="dash-recent-label">Recent</span>
              {recent.map((r, i) => (
                <button key={i} type="button" className="dash-recent-chip" onClick={() => applyRecent(r)} title="Use this search again">
                  {shortPlace(r.loc1)} to {shortPlace(r.loc2)}{r.extras?.length ? ` +${r.extras.length}` : ''} · {recentLabel(r)}
                </button>
              ))}
              <button
                type="button"
                className="dash-recent-clear"
                onClick={() => { try { localStorage.removeItem(RECENT_KEY); } catch { /* ignore */ } setRecent([]); }}
              >
                Clear
              </button>
            </div>
          )}

          {/* Step 1 */}
          <div className="dash-step">
            <div className="dash-step-head">
              <span className="dash-step-num">1</span>
              <h2>Where is everyone starting from?</h2>
              <button type="button" className="dash-link-btn" onClick={tryExample}>Try an example</button>
            </div>
            <div className="dash-locs">
              <div className={`dash-field ${showError && !loc1.trim() ? 'error' : ''}`} ref={wrap1}>
                <Navigation className="dash-field-icon" size={18} />
                <div className="dash-field-body">
                  <label htmlFor="loc1">You</label>
                  <input
                    id="loc1"
                    ref={input1Ref}
                    type="text"
                    autoComplete="off"
                    placeholder="Your address, area or city"
                    value={query1}
                    onChange={(e) => { onSearch1(e.target.value); setShowError(false); }}
                    onFocus={() => { setFocused1(true); if (query1 === loc1) fetchSuggestions(query1, setOptions1); }}
                    onKeyDown={handleKeyDown1}
                  />
                </div>
                {!query1 && (
                  <button type="button" className="dash-locate-btn" onClick={useMyLocation} disabled={locating} title="Use my current location" aria-label="Use my current location">
                    {locating ? <Loader2 size={14} className="dash-spin" /> : <LocateFixed size={14} />}
                    <span>{locating ? 'Locating…' : 'Use my location'}</span>
                  </button>
                )}
                {query1 && (
                  <button type="button" className="dash-search-clear" onClick={handleClear1} title="Clear" aria-label="Clear your location">
                    <X size={16} />
                  </button>
                )}
                {focused1 && (
                  <SuggestionDropdown options={options1} onSelect={select1} highlightedIndex={highlightedIndex1} setHighlightedIndex={setHighlightedIndex1} isDark={isDark} />
                )}
              </div>

              <button
                type="button"
                className="dash-swap-btn"
                title="Swap locations"
                aria-label="Swap locations"
                onClick={() => {
                  const tq = query1; const tl = loc1;
                  setQuery1(query2); setLoc1(loc2);
                  setQuery2(tq); setLoc2(tl);
                }}
              >
                <ArrowRightLeft size={16} />
              </button>

              <div className={`dash-field ${showError && !loc2.trim() ? 'error' : ''}`} ref={wrap2}>
                <MapPin className="dash-field-icon" size={18} />
                <div className="dash-field-body">
                  <label htmlFor="loc2">Friend</label>
                  <input
                    id="loc2"
                    ref={input2Ref}
                    type="text"
                    autoComplete="off"
                    placeholder="Their address, area or city"
                    value={query2}
                    onChange={(e) => { onSearch2(e.target.value); setShowError(false); }}
                    onFocus={() => { setFocused2(true); if (query2 === loc2) fetchSuggestions(query2, setOptions2); }}
                    onKeyDown={handleKeyDown2}
                  />
                </div>
                {query2 && (
                  <button type="button" className="dash-search-clear" onClick={handleClear2} title="Clear" aria-label="Clear friend's location">
                    <X size={16} />
                  </button>
                )}
                {focused2 && (
                  <SuggestionDropdown options={options2} onSelect={select2} highlightedIndex={highlightedIndex2} setHighlightedIndex={setHighlightedIndex2} isDark={isDark} />
                )}
              </div>
            </div>
            {extras.length > 0 && (
              <div className="dash-extras">
                {extras.map((e, i) => (
                  <LocationField
                    key={i}
                    id={`loc${i + 3}`}
                    label={`Person ${'CD'[i]}`}
                    value={e.query}
                    error={showError && !e.loc.trim()}
                    isDark={isDark}
                    onTextChange={(text) => { setExtras((prev) => prev.map((x, j) => j === i ? { query: text, loc: '' } : x)); setShowError(false); }}
                    onSelect={(addr) => setExtras((prev) => prev.map((x, j) => j === i ? { query: addr, loc: addr } : x))}
                    onRemove={() => setExtras((prev) => prev.filter((_, j) => j !== i))}
                  />
                ))}
              </div>
            )}
            {extras.length < 2 && (
              <button type="button" className="dash-add-person" onClick={() => setExtras((prev) => [...prev, { query: '', loc: '' }])}>
                <Plus size={15} /> Add another person
              </button>
            )}
            {locateError && (
              <p className="dash-error" role="alert">{locateError}</p>
            )}
            {showError && !locationsFilled && (
              <p className="dash-error" role="alert">Please choose every location from the suggestions to continue.</p>
            )}
          </div>

          {/* Step 2 */}
          <div className="dash-step">
            <div className="dash-step-head">
              <span className="dash-step-num">2</span>
              <h2>What are you looking for?</h2>
            </div>
            <div className="dash-chips" role="radiogroup" aria-label="Place type">
              {VENUE_TYPES.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={placeType === id}
                  className={`dash-chip ${placeType === id ? 'active' : ''}`}
                  onClick={() => setPlaceType(id)}
                >
                  <Icon size={18} />
                  {label}
                </button>
              ))}
              <button
                type="button"
                role="radio"
                aria-checked={placeType === 'custom'}
                className={`dash-chip dash-chip-custom ${placeType === 'custom' ? 'active' : ''}`}
                onClick={() => setPlaceType('custom')}
              >
                <CUSTOM_TYPE.Icon size={18} />
                {CUSTOM_TYPE.label}…
              </button>
            </div>

            {placeType === 'custom' && (
              <div className="dash-custom">
                <label htmlFor="custom-query">What are you looking for?</label>
                <input
                  id="custom-query"
                  type="text"
                  maxLength={80}
                  autoFocus
                  autoComplete="off"
                  placeholder="For example: vegan food, board game cafe, dentist"
                  value={customQuery}
                  onChange={(e) => { setCustomQuery(e.target.value); setShowError(false); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') onFind(); }}
                />
                <p className="dash-hint">Type anything: a kind of food, a shop or a service. We look for it around the middle point.</p>
                {showError && !customOk && (
                  <p className="dash-error" role="alert">Tell us what you are looking for (at least 2 letters).</p>
                )}
              </div>
            )}
          </div>

          {/* Step 3 */}
          <div className="dash-step">
            <div className="dash-step-head">
              <span className="dash-step-num">3</span>
              <h2>How and when are you travelling?</h2>
            </div>
            <div className="dash-how-row">
              <div className="dash-seg" role="radiogroup" aria-label="Travel mode">
                {TRAVEL_MODES.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={travelMode === id}
                    className={`dash-seg-btn ${travelMode === id ? 'active' : ''}`}
                    onClick={() => setTravelMode(id)}
                  >
                    <Icon size={16} />
                    {label}
                  </button>
                ))}
              </div>

              <div className="dash-when" ref={wrapSchedule}>
                <button type="button" className="dash-when-btn" onClick={() => setShowCalendar((p) => !p)} aria-expanded={showCalendar}>
                  <CalendarDays size={18} />
                  <span className="dash-when-text">
                    <span className="dash-when-label">When</span>
                    <span className="dash-when-value">{formatSchedule()}</span>
                  </span>
                  <ChevronDown size={14} />
                </button>
                {showCalendar && (
                  <CalendarPopup
                    date={scheduleDate} setDate={setScheduleDate}
                    timeHour={schedHour} setTimeHour={setSchedHour}
                    timeMin={schedMin} setTimeMin={setSchedMin}
                    amPm={schedAmPm} setAmPm={setSchedAmPm}
                    onClose={() => setShowCalendar(false)}
                  />
                )}
              </div>
            </div>
            <p className="dash-hint">Driving times use expected traffic for the time you pick.</p>
          </div>

          {/* Submit */}
          <div className="dash-submit">
            <p className="dash-summary">
              {bothFilled
                ? <>Looking for <strong>{placeLabel}</strong> in the middle of <strong>{joinNames(placeNames)}</strong> by <strong>{selectedTravel?.label.toLowerCase()}</strong>.</>
                : <>Add all locations to see {placeLabel} suggestions.</>}
            </p>
            <button type="button" className="dash-find-btn" onClick={onFind}>
              <Search size={18} />
              Find places halfway
            </button>
          </div>
        </div>
      </section>

      {/* ─── Editor's Picks ─── */}
      <section className="dash-picks" id="picks">
        <div className="dash-picks-header">
          <h2>Editor&apos;s Picks</h2>
          <a href="/editors-recommendation">View all locations <ArrowRight size={16} /></a>
        </div>
        <div className="dash-picks-underline" />
        <p className="dash-picks-sub">Hand-picked places in Bengaluru that are great for meeting up. More cities are coming soon.</p>

        {/* Top Row — 2 large cards */}
        <div className="dash-cards-top">
          <div className="dash-card dash-card-large" onClick={() => navigate('/editors-recommendation#lupa-bengaluru')}>
            <img src="/images/real/lupa.jpg" alt="Lupa Bengaluru" />
            <div className="dash-card-overlay">
              <div className="dash-card-badge top-rated">Top Rated</div>
              <div className="dash-card-rating">★ 4.9 (120 reviews)</div>
              <div className="dash-card-title">Lupa Bengaluru</div>
              <div className="dash-card-desc">Modern European from risottos to bone marrow. A sprawling space with a welcoming courtyard in Tuscany style.</div>
            </div>
          </div>
          <div className="dash-card dash-card-large" onClick={() => navigate('/editors-recommendation#13th-floor-bar')}>
            <img src="/images/real/13th_floor.jpg" alt="13th Floor Bar" />
            <div className="dash-card-overlay">
              <div className="dash-card-title">13th Floor Bar</div>
              <div className="dash-card-desc">Iconic rooftop bar promising great ambience and the best views of the Bengaluru skyline.</div>
            </div>
          </div>
        </div>

        {/* Bottom Row — 3 small cards */}
        <div className="dash-cards-bottom">
          <div className="dash-card dash-card-small" onClick={() => navigate('/editors-recommendation#suzy-q')}>
            <img src="/images/real/suzy_q.jpg" alt="Suzy Q" />
            <div className="dash-card-overlay">
              <div className="dash-card-title">Suzy Q</div>
              <div className="dash-card-desc" style={{ fontSize: 11 }}>CUNNINGHAM ROAD · GLOBAL FOOD</div>
            </div>
          </div>
          <div className="dash-card dash-card-small" onClick={() => navigate('/editors-recommendation#the-polo-club')}>
            <img src="/images/real/polo_club.jpg" alt="The Polo Club" />
            <div className="dash-card-overlay">
              <div className="dash-card-title">The Polo Club</div>
              <div className="dash-card-desc" style={{ fontSize: 11 }}>THE OBEROI · GARDEN</div>
            </div>
          </div>
          <div className="dash-card dash-card-small" onClick={() => navigate('/editors-recommendation#spice-terrace')}>
            <img src="/images/real/spice_terrace.jpg" alt="Spice Terrace" />
            <div className="dash-card-overlay">
              <div className="dash-card-title">Spice Terrace</div>
              <div className="dash-card-desc" style={{ fontSize: 11 }}>JW MARRIOTT · POOLSIDE</div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── How It Works ─── */}
      <section className="dash-how2" id="how">
        <h2>How it works</h2>
        <p className="dash-how2-sub">Three quick steps. No sign-up needed.</p>
        <div className="dash-how2-grid">
          {steps.map((st, i) => (
            <div className="dash-how2-card" key={i}>
              <div className="dash-how2-icon"><st.icon size={22} /></div>
              <div className="dash-how2-step">Step {i + 1}</div>
              <h3>{st.title}</h3>
              <p>{st.desc}</p>
            </div>
          ))}
        </div>
        <div className="dash-fair">
          <div className="dash-fair-col bad">
            <div className="dash-fair-tag">Not fair</div>
            <p>The exact middle of the map can mean one person travels much longer than the others.</p>
          </div>
          <div className="dash-fair-col good">
            <div className="dash-fair-tag">Fair</div>
            <p>We check the real travel time for everyone, and show places that work for each person.</p>
          </div>
        </div>
      </section>

      {/* ─── Footer ─── */}
      <footer className="dash-footer">
        <div className="dash-footer-left">
          <div className="dash-footer-logo">Midway</div>
          <div className="dash-footer-copy">&copy; {new Date().getFullYear()} Midway Place Finder</div>
        </div>
        <div className="dash-footer-links">
          <a href="#how" onClick={scrollTo('how')}>How it works</a>
          <a href="#picks" onClick={scrollTo('picks')}>Editor&apos;s picks</a>
          <a href="/privacy" onClick={(e) => { e.preventDefault(); navigate('/privacy'); }}>Privacy Policy</a>
          <a href="/terms" onClick={(e) => { e.preventDefault(); navigate('/terms'); }}>Terms of Service</a>
          {authConfig.billingEnabled && <a href="/refunds" onClick={(e) => { e.preventDefault(); navigate('/refunds'); }}>Refunds</a>}
          {SITE.contactEmail && <a href={`mailto:${SITE.contactEmail}?subject=Midway%20feedback`}>Send feedback</a>}
        </div>
      </footer>
    </div>
  );
};

export default Dashboard;
