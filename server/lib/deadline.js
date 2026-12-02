// A search makes many Google calls one after another. This gives the whole search one
// time limit: once it has run out, no further Google call is started and the search
// ends with a clear message (and the person's credit is returned).
import { AsyncLocalStorage } from 'node:async_hooks';
import { AppError } from './errors.js';

const storage = new AsyncLocalStorage();

export const SEARCH_DEADLINE_MS = Number(process.env.SEARCH_DEADLINE_MS) || 40 * 1000;

// Run `work` with a deadline that every Google call made inside it can see
export function withDeadline(ms, work) {
  return storage.run({ endsAt: Date.now() + ms }, work);
}

// Call before starting any new piece of work. Throws once the deadline has passed.
export function assertTimeLeft() {
  const ctx = storage.getStore();
  if (ctx && Date.now() > ctx.endsAt) {
    throw new AppError(504, 'SEARCH_TIMEOUT', 'This search took too long. Please try again, or try a smaller area.');
  }
}
