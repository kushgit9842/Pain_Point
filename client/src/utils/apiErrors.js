// Friendly messages for things that can go wrong when the website talks to our server.
// The server already sends plain-language messages; these cover the cases where it
// could not be reached or sent something unexpected.

export function searchErrorMessage(status, data) {
  if (data && typeof data.error === 'string' && data.error) return data.error;
  if (status === 429) return 'You are searching very quickly. Please wait a minute and try again.';
  if (status >= 500) return 'Midway is having trouble right now. Please try again in a moment.';
  return 'Something went wrong with the search. Please try again.';
}

export function networkErrorMessage() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return "You're offline. Check your internet connection and try again.";
  }
  return "We couldn't reach Midway's server. It may be waking up or briefly unavailable. Please try again in a moment.";
}
