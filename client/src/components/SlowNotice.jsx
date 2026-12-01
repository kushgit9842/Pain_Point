import React, { useEffect, useState } from 'react';

// Shown when something takes unusually long. Our free hosting sleeps when nobody uses
// the site, and the first request can take up to about a minute to wake it.
export default function SlowNotice({ active, after = 6000 }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!active) {
      setSlow(false);
      return undefined;
    }
    const timer = setTimeout(() => setSlow(true), after);
    return () => clearTimeout(timer);
  }, [active, after]);

  if (!slow) return null;
  return (
    <div className="mm-slow" role="status" aria-live="polite">
      <span className="mm-slow-dot" aria-hidden="true" />
      Waking up the server. This can take up to a minute the first time, then it is fast.
    </div>
  );
}
