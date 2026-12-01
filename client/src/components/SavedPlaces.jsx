import React from 'react';
import { Heart, MapPin, Star } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useSavedPlaces, removeSavedPlace } from '../utils/savedPlaces';
import { photoUrl } from './VenueCard/useVenueData';
import './topPicks.css';

const shortAddress = (a) => String(a || '').split(',').slice(0, 2).join(',').trim();
const mapsLink = (p) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}&query_place_id=${encodeURIComponent(p.place_id)}`;

// The places a person hearted on the results page
export default function SavedPlaces() {
  const { user, config, ready } = useAuth();
  const saved = useSavedPlaces();

  if (!ready || !saved.length) return null;
  if (config.authEnabled && !user) return null;

  return (
    <section className="tp tp-saved" id="saved">
      <div className="tp-head"><h2>Your saved places</h2></div>
      <p className="tp-sub">Tap the heart on a result to save it. Kept only on this device.</p>
      <div className="tp-grid">
        {saved.map((p) => (
          <div key={p.place_id} className="tp-card tp-card-saved">
            <a className="tp-link" href={mapsLink(p)} target="_blank" rel="noreferrer">
              <div className="tp-photo">
                {p.photo ? <img src={photoUrl(p.photo, 400)} alt="" loading="lazy" /> : <MapPin size={28} />}
              </div>
              <div className="tp-body">
                <strong>{p.name}</strong>
                {p.rating > 0 && (
                  <span className="tp-rating"><Star size={13} fill="currentColor" /> {p.rating} <em>({p.reviews.toLocaleString('en-IN')})</em></span>
                )}
                <span className="tp-addr">{shortAddress(p.address)}</span>
              </div>
            </a>
            <button type="button" className="tp-unsave" onClick={() => removeSavedPlace(p.place_id)} aria-label={`Remove ${p.name} from saved places`} title="Remove">
              <Heart size={16} fill="currentColor" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
