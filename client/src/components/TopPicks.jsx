import React, { useState } from 'react';
import { Star, MapPin } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { getToken } from '../auth/session';
import { VENUE_TYPES } from '../constants/searchOptions';
import { readTopPicks, clearTopPicks } from '../utils/topPicks';
import { photoUrl } from './VenueCard/useVenueData';
import { track } from '../utils/analytics';
import './topPicks.css';

// Ideas for people with no search yet. Each one chooses the place type for them.
const OCCASIONS = [
  { type: 'cafe', title: 'Coffee catch-up', line: 'A quiet cafe that is fair for both of you' },
  { type: 'restaurant', title: 'Team lunch', line: 'Somewhere everyone can reach in similar time' },
  { type: 'bar', title: 'Drinks after work', line: 'Bars between your offices or homes' },
  { type: 'movie_theater', title: 'Movie night', line: 'A cinema that is a fair trip for all' },
  { type: 'park', title: 'Weekend walk', line: 'A park in the middle, no one travels far' },
  { type: 'bakery', title: 'Sweet treat', line: 'Bakeries and dessert spots halfway' },
];

const shortAddress = (a) => String(a || '').split(',').slice(0, 2).join(',').trim();
const mapsLink = (p) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}&query_place_id=${encodeURIComponent(p.place_id)}`;

export default function TopPicks({ onChoose }) {
  const { user, config, ready } = useAuth();
  const [saved, setSaved] = useState(() => readTopPicks());

  // Someone who is not signed in sees the ideas at once; a returning person waits for their account
  if (!ready && getToken()) return <section className="tp" id="picks" aria-hidden="true" />;

  const signedIn = !config.authEnabled || Boolean(user);
  const venue = saved && VENUE_TYPES.find((v) => v.id === saved.placeType);

  // 1. Someone who has already searched: the best of what they saw
  if (saved && signedIn) {
    const what = saved.placeType === 'custom' ? `“${saved.query}”` : (venue?.plural || 'places');
    const when = new Date(saved.savedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    return (
      <section className="tp" id="picks">
        <div className="tp-head">
          <h2>Top rated {what} from your last search</h2>
          <button type="button" className="tp-clear" onClick={() => { clearTopPicks(); setSaved(null); }}>Clear</button>
        </div>
        <p className="tp-sub">From your search on {when}. Kept only on this device for 7 days.</p>
        <div className="tp-grid">
          {saved.picks.map((p) => (
            <a
              key={p.place_id}
              className="tp-card"
              href={mapsLink(p)}
              target="_blank"
              rel="noreferrer"
              onClick={() => track('top_pick_opened', { type: saved.placeType })}
            >
              <div className="tp-photo">
                {p.photo ? <img src={photoUrl(p.photo, 400)} alt="" loading="lazy" /> : <MapPin size={28} />}
              </div>
              <div className="tp-body">
                <strong>{p.name}</strong>
                <span className="tp-rating"><Star size={13} fill="currentColor" /> {p.rating} <em>({p.reviews.toLocaleString('en-IN')})</em></span>
                <span className="tp-addr">{shortAddress(p.address)}</span>
              </div>
            </a>
          ))}
        </div>
      </section>
    );
  }

  // 2. Everyone else: ideas that work in any city
  return (
    <section className="tp" id="picks">
      <div className="tp-head"><h2>Ideas to get you started</h2></div>
      <p className="tp-sub">Pick one, add where everyone is, and we find the fair spot.</p>
      <div className="tp-grid tp-grid-ideas">
        {OCCASIONS.map((o) => {
          const Icon = VENUE_TYPES.find((v) => v.id === o.type)?.Icon;
          return (
            <button key={o.title} type="button" className="tp-idea" onClick={() => onChoose?.(o.type)}>
              {Icon && <Icon size={22} />}
              <strong>{o.title}</strong>
              <span>{o.line}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
