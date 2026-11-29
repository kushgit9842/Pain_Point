
import React from 'react';
import SegmentedControl from './SegmentedControl';
import SearchRadiusSlider from './SearchRadiusSlider';
import TimeDifferenceSlider from './TimeDifferenceSlider';
import { Info } from 'lucide-react';

const SidebarFilters = ({
  searchMode,
  onSearchModeChange,
  searchRadius,
  onSearchRadiusChange,
  timeDifferenceMargin,
  onTimeDifferenceMarginChange,
  isDark
}) => {
  return (
    <div style={{
      padding: '8px 16px',
      borderBottom: isDark ? '1px solid #1e293b' : '1px solid #e2e8f0',
      paddingLeft: '25px',
      background: isDark ? '#0c0e17' : 'white'
    }}>
      <SegmentedControl
        options={[
          { value: 'distance', label: 'Distance' },
          { value: 'time', label: 'Travel time' }
        ]}
        selected={searchMode}
        label="Filter by"
        onChange={onSearchModeChange}
        isDark={isDark}
      />

      <div style={{ marginTop: '0px' }}>
        {searchMode === 'time' ? (
          <TimeDifferenceSlider
            value={timeDifferenceMargin}
            onChange={onTimeDifferenceMarginChange}
            min={0}
            max={30}
            isDark={isDark}
          />
        ) : (
          <SearchRadiusSlider
            value={searchRadius}
            onChange={onSearchRadiusChange}
            min={1}
            max={10}
            isDark={isDark}
          />
        )}
      </div>

      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        marginTop: '12px',
        color: isDark ? '#94a3b8' : '#64748b',
        fontSize: '11px',
        paddingLeft: '4px',
        paddingBottom: '4px'
      }}>
        <Info size={14} style={{ flexShrink: 0, opacity: 0.8 }} />
        <span style={{ fontWeight: 500 }}>
          {searchMode === 'time'
            ? 'Only show places where both of you travel for a similar time'
            : 'Only show places within this distance of the midpoint'}
        </span>
      </div>
    </div>
  );
};

export default SidebarFilters;