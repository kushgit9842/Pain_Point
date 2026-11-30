import {
  UtensilsCrossed, Coffee, Beer, TreePine, Dumbbell, Hotel,
  Croissant, Clapperboard, ShoppingBag,
  Car, Footprints, Bike,
} from 'lucide-react';

// Place categories the user can search for. `id` is sent to the server as `placeType`.
export const VENUE_TYPES = [
  { id: 'restaurant', label: 'Restaurant', plural: 'restaurants', Icon: UtensilsCrossed },
  { id: 'cafe', label: 'Cafe', plural: 'cafes', Icon: Coffee },
  { id: 'bar', label: 'Bar', plural: 'bars', Icon: Beer },
  { id: 'park', label: 'Park', plural: 'parks', Icon: TreePine },
  { id: 'gym', label: 'Gym', plural: 'gyms', Icon: Dumbbell },
  { id: 'hotel', label: 'Hotel', plural: 'hotels', Icon: Hotel },
  { id: 'bakery', label: 'Bakery', plural: 'bakeries', Icon: Croissant },
  { id: 'movie_theater', label: 'Movie theatre', plural: 'movie theatres', Icon: Clapperboard },
  { id: 'shopping_mall', label: 'Shopping mall', plural: 'shopping malls', Icon: ShoppingBag },
];

// Travel modes. `id` is sent to the server as `travelMode`.
export const TRAVEL_MODES = [
  { id: 'driving', label: 'Drive', Icon: Car },
  { id: 'walking', label: 'Walk', Icon: Footprints },
  { id: 'bicycling', label: 'Bike', Icon: Bike },
];
