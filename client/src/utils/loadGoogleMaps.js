// Loads the Google Maps script once, only when a page that shows a map asks for it.
// Uses the stable release (no beta channel). Calling it again returns the same promise.
let pending = null;

export function loadGoogleMaps(apiKey) {
  if (window.google?.maps?.Map) return Promise.resolve(window.google);
  if (pending) return pending;

  pending = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey || "")}&libraries=places,marker&v=weekly`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google);
    script.onerror = (err) => {
      pending = null; // allow another try
      reject(err);
    };
    document.head.appendChild(script);
  });
  return pending;
}
