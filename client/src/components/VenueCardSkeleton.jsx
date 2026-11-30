import React from 'react';

// Grey placeholder with the same shape as a venue card, shown while results load.
const Bar = ({ w, h = 12, r = 6, style }) => (
  <div className="mm-skel" style={{ width: w, height: h, borderRadius: r, ...style }} />
);

const VenueCardSkeleton = () => (
  <div
    aria-hidden="true"
    style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 20,
      padding: 16,
      marginBottom: 12,
      display: 'flex',
      flexDirection: 'column',
      gap: 12,
    }}
  >
    <Bar w="62%" h={20} />
    <Bar w="34%" h={12} />
    <div style={{ display: 'flex', gap: 8, overflow: 'hidden' }}>
      {[0, 1, 2, 3].map((i) => <Bar key={i} w={64} h={64} r={12} style={{ flexShrink: 0 }} />)}
    </div>
    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
      <Bar w={36} h={36} r={18} style={{ flexShrink: 0 }} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <Bar w="90%" />
        <Bar w="60%" />
      </div>
    </div>
    <Bar w="100%" h={48} r={24} />
    <div style={{ display: 'flex', gap: 8 }}>
      <Bar w="50%" h={40} r={20} />
      <Bar w="50%" h={40} r={20} />
    </div>
  </div>
);

export default VenueCardSkeleton;
