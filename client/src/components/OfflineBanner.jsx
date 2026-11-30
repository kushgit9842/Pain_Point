import React, { useEffect, useState } from 'react';

// A thin bar across the top while the device has no internet connection.
const OfflineBanner = () => {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  if (online) return null;
  return (
    <div className="mm-offline" role="status" aria-live="polite">
      You're offline. Searching and maps need an internet connection.
    </div>
  );
};

export default OfflineBanner;
