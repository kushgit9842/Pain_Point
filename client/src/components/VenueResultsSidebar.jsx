import React, { useState, useRef, useEffect } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import VenueCard from './VenueCard';
import SidebarHeader from './SidebarHeader';
import FiltersPanel from './FiltersPanel';
import { countActiveFilters, DEFAULT_FILTERS } from '../utils/venueView';
import { VENUE_TYPES, TRAVEL_MODES } from '../constants/searchOptions';

const VenueResultsSidebar = ({ 
  venues, 
  isOpen, 
  onToggle, 
  onVenueHover, 
  onVenueClick,
  selectedVenueId,
  currentPage,
  totalPages,
  onPageChange,
  totalResults,
  hoveredVenueId,
  itemsPerPage,
  loading,
  // Filter controls
  searchMode,
  onSearchModeChange,
  searchRadius,
  onSearchRadiusChange,
  timeDifferenceMargin,
  onTimeDifferenceMarginChange,
  isDark,
  onToggleDark,
  location1,
  location2,
  placeType,
  onPlaceTypeChange,
  travelMode,
  onTravelModeChange,
  totalAll,
  sortBy,
  onSortChange,
  filters,
  onFiltersChange,
  onShare,
  extraLocations
}) => {
  const listContainerRef = useRef(null);
  // The refine and sort controls live in a pop-up panel over the list
  const [panelOpen, setPanelOpen] = useState(false);

  const venueLabel = VENUE_TYPES.find((v) => v.id === placeType)?.label;
  const travelLabel = TRAVEL_MODES.find((t) => t.id === travelMode)?.label;
  const limitLabel = searchMode === 'distance'
    ? `within ${searchRadius} km`
    : `travel time within ${timeDifferenceMargin} min`;
  const summary = [venueLabel, travelLabel, limitLabel].filter(Boolean).join(' · ');

  // Scroll list to top when page changes
  useEffect(() => {
    if (listContainerRef.current) {
      listContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [currentPage]);

  return (
    <>
      {/* Sidebar */}
      <div
        className="venue-results-sidebar"
        style={{
          position: 'fixed',
          left: 0,
          top: 0,
          bottom: 0,
          width: 'min(30vw, 550px)',
          minWidth: '320px',
          background: isDark ? '#0c0e17' : 'white',
          borderRight: isDark ? '1px solid #1e293b' : '1px solid #e2e8f0',
          transform: isOpen ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 0.3s ease',
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          boxShadow: isDark ? '4px 0 20px rgba(0,0,0,0.5)' : '4px 0 12px rgba(0,0,0,0.08)',
          isolation: 'isolate'
        }}
      >

        {/* Header */}
        <SidebarHeader 
          totalResults={totalResults} 
          onToggle={onToggle} 
          isDark={isDark}
          onToggleDark={onToggleDark}
          loading={loading}
          location1={location1}
          location2={location2}
          placeType={placeType}
          summary={[summary, sortBy !== 'fairest' ? 'sorted' : null].filter(Boolean).join(' · ')}
          activeCount={countActiveFilters(filters)}
          onOpenFilters={() => setPanelOpen(true)}
          onShare={onShare}
          extraLocations={extraLocations}
        />

        {/* Results range */}
        {!loading && totalResults > 0 && (
          <div style={{
            padding: '8px 22px',
            fontSize: '12px',
            fontWeight: 600,
            color: isDark ? '#94a3b8' : '#64748b',
            borderBottom: isDark ? '1px solid #1e293b' : '1px solid #e2e8f0',
            background: isDark ? '#0c0e17' : 'white'
          }}>
            Showing {(currentPage - 1) * itemsPerPage + 1}–{Math.min(currentPage * itemsPerPage, totalResults)} of {totalResults}{totalAll > totalResults ? ` (${totalAll - totalResults} hidden by filters)` : ''}. Hover a place to see it on the map.
          </div>
        )}

        {/* Venue list, with the filters panel opening over it */}
        <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {panelOpen && (
          <FiltersPanel
            isDark={isDark}
            onClose={() => setPanelOpen(false)}
            loading={loading}
            resultCount={totalResults}
            placeType={placeType}
            onPlaceTypeChange={onPlaceTypeChange}
            travelMode={travelMode}
            onTravelModeChange={onTravelModeChange}
            searchMode={searchMode}
            onSearchModeChange={onSearchModeChange}
            searchRadius={searchRadius}
            onSearchRadiusChange={onSearchRadiusChange}
            timeDifferenceMargin={timeDifferenceMargin}
            onTimeDifferenceMarginChange={onTimeDifferenceMarginChange}
            showResultControls={!loading && totalAll > 0}
            sortBy={sortBy}
            onSortChange={onSortChange}
            filters={filters}
            onFiltersChange={onFiltersChange}
          />
        )}
        <div
          ref={listContainerRef}
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '16px 12px'
          }}
        >
          {loading ? (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '60px 20px',
              color: '#64748b'
            }}>
              <div style={{
                position: 'relative',
                width: '64px',
                height: '64px',
                marginBottom: '20px'
              }}>
                <div style={{
                  position: 'absolute', width: '100%', height: '100%',
                  border: '3px solid #f1f5f9', borderRadius: '50%'
                }} />
                <div style={{
                  position: 'absolute', width: '100%', height: '100%',
                  border: '3px solid transparent', borderTopColor: '#6366f1',
                  borderRadius: '50%', animation: 'spin 0.8s cubic-bezier(0.5, 0.1, 0.4, 0.9) infinite'
                }} />
                <div style={{
                  position: 'absolute', top: '15%', left: '15%', width: '70%', height: '70%',
                  border: '3px solid transparent', borderTopColor: '#8b5cf6',
                  borderRadius: '50%', animation: 'spin 1.2s cubic-bezier(0.5, 0.1, 0.4, 0.9) reverse infinite'
                }} />
              </div>
              <p style={{ fontSize: '15px', fontWeight: 600, color: isDark ? '#f8fafc' : '#0f172a' }}>Finding places for you both</p>
              <p style={{ fontSize: '13px', color: '#64748b', marginTop: '4px' }}>Checking travel times for each place. This can take a few seconds.</p>
              <style>{
                `@keyframes spin {
                  0% { transform: rotate(0deg); }
                  100% { transform: rotate(360deg); }
                }`
              }</style>
            </div>
          ) : venues.length === 0 ? (
            <div style={{
              textAlign: 'center',
              padding: '40px 20px',
              color: isDark ? '#94a3b8' : '#64748b'
            }}>
              <p style={{ fontSize: '16px', fontWeight: 700, color: isDark ? '#f8fafc' : '#0f172a', margin: 0 }}>
                {totalAll > 0 ? 'No places match your filters' : 'No places match yet'}
              </p>
              {totalAll > 0 && (
                <button
                  type="button"
                  onClick={() => onFiltersChange(DEFAULT_FILTERS)}
                  style={{
                    marginTop: '14px', padding: '10px 18px', borderRadius: '10px', border: 'none',
                    background: '#2563eb', color: '#fff', fontWeight: 600, fontSize: '14px', cursor: 'pointer'
                  }}
                >
                  Clear {countActiveFilters(filters)} filter{countActiveFilters(filters) === 1 ? '' : 's'}
                </button>
              )}
              <p style={{ fontSize: '14px', marginTop: '8px', lineHeight: 1.5 }}>
                {totalAll > 0 ? 'Loosen a filter to see more places.' : searchMode === 'distance'
                  ? 'Try a larger distance, a different place type, or another way of travelling.'
                  : 'Try allowing a bigger travel time difference, or a different place type.'}
              </p>
              {totalAll === 0 && searchMode === 'distance' && searchRadius < 10 && (
                <button
                  type="button"
                  onClick={() => onSearchRadiusChange(Math.min(searchRadius + 3, 10))}
                  style={{
                    marginTop: '14px', padding: '10px 18px', borderRadius: '10px', border: 'none',
                    background: '#2563eb', color: '#fff', fontWeight: 600, fontSize: '14px', cursor: 'pointer'
                  }}
                >
                  Search up to {Math.min(searchRadius + 3, 10)} km
                </button>
              )}
            </div>
          ) : (
            venues.map((venue, index) => {
              return (
                <div 
                  key={venue.place_id}
                  onMouseEnter={() => onVenueHover && onVenueHover(venue.place_id)}
                  onMouseLeave={() => onVenueHover && onVenueHover(null)}
                  className={`transition-transform duration-200 ${hoveredVenueId === venue.place_id ? 'translate-y-[-2px]' : ''} mb-2 flex justify-center`}
                >
                  <VenueCard
                    placeId={venue.place_id}
                    locationInfo={venue}
                    onClick={() => onVenueClick(venue.place_id)}
                  />
                </div>
              );
            })
          )}

          {/* Pagination - Scrollable */}
          {totalPages > 1 && !loading && (
            <div style={{
              marginTop: '20px',
              paddingTop: '20px',
              borderTop: isDark ? '1px solid #1e293b' : '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <button
                onClick={() => onPageChange(currentPage - 1)}
                disabled={currentPage === 1}
                style={{
                  background: currentPage === 1 ? (isDark ? '#111321' : '#f1f5f9') : (isDark ? '#161928' : 'white'),
                  color: currentPage === 1 ? (isDark ? '#475569' : '#94a3b8') : '#4F46E5',
                  border: isDark ? '1px solid #334155' : '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                  transition: 'all 0.2s ease',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  boxShadow: currentPage === 1 ? 'none' : '0 2px 4px rgba(0,0,0,0.05)'
                }}
              >
                <ChevronLeft size={16} /> Prev
              </button>

              <span style={{ fontSize: '13px', color: isDark ? '#94a3b8' : '#64748b', fontWeight: 600 }}>
                Page {currentPage} of {totalPages}
              </span>

              <button
                onClick={() => onPageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                style={{
                  background: currentPage === totalPages ? (isDark ? '#111321' : '#f1f5f9') : (isDark ? '#161928' : 'white'),
                  color: currentPage === totalPages ? (isDark ? '#475569' : '#94a3b8') : '#4F46E5',
                  border: isDark ? '1px solid #334155' : '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                  transition: 'all 0.2s ease',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  boxShadow: currentPage === totalPages ? 'none' : '0 2px 4px rgba(0,0,0,0.05)'
                }}
              >
                Next <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
        </div>
      </div>
    </>
  );
};

export default VenueResultsSidebar;
