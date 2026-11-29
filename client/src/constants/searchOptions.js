import {
  UtensilsCrossed, Coffee, Beer, TreePine, Dumbbell, Hotel,
  Car, Footprints, Bike,
} from 'lucide-react';

// Place categories the user can search for. `id` is sent to the server as `placeType`.
export const VENUE_TYPES = [
  { id: 'restaurant', label: 'Restaurant', Icon: UtensilsCrossed },
  { id: 'cafe', label: 'Cafe', Icon: Coffee },
  { id: 'bar', label: 'Bar', Icon: Beer },
  { id: 'park', label: 'Park', Icon: TreePine },
  { id: 'gym', label: 'Gym', Icon: Dumbbell },
  { id: 'hotel', label: 'Hotel', Icon: Hotel },
];

// Travel modes. `id` is sent to the server as `travelMode`.
export const TRAVEL_MODES = [
  { id: 'driving', label: 'Drive', Icon: Car },
  { id: 'walking', label: 'Walk', Icon: Footprints },
  { id: 'bicycling', label: 'Bike', Icon: Bike },
];
