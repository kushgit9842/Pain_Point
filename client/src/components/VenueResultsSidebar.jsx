import React, { useState, useRef, useEffect } from 'react';
import { X, ChevronLeft, ChevronRight, ArrowLeft, SlidersHorizontal, Map as MapIcon, List as ListIcon } from 'lucide-react';
import VenueCard from './VenueCard';
import SidebarHeader from './SidebarHeader';
import FiltersPanel from './FiltersPanel';
import { track } from '../utils/analytics';
import VenueCardSkeleton from './VenueCardSkeleton';
import { SORT_OPTIONS } from '../utils/venueView';
import { VENUE_TYPES, TRAVEL_MODES, CUSTOM_TYPE } from '../constants/searchOptions';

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
  onShare,
  extraLocations,
  priceAvailable = true,
  isMobile = false,
  mobileView = 'list',
  onMobileViewChange,
  width = null,
  onWidthChange,
  onWidthCommit,
  searchQuery = '',
  onApplyCustomSearch
}) => {
  const listContainerRef = useRef(null);
  // The refine and sort controls live in a pop-up panel over the list
  const [panelOpen, setPanelOpen] = useState(false);

  // A one-time tip for first-time visitors
  const [tipOpen, setTipOpen] = useState(() => {
    try { return localStorage.getItem('midway-results-tip') !== '1'; } catch { return true; }
  });
  const dismissTip = () => {
    setTipOpen(false);
    try { localStorage.setItem('midway-results-tip', '1'); } catch { /* shown again next visit */ }
  };

  // Phones: the results sit in a bottom sheet that can be dragged between three heights
  const [sheetState, setSheetState] = useState('peek'); // 'peek' | 'half' | 'full'
  const [dragH, setDragH] = useState(null);
  const [vh, setVh] = useState(() => window.innerHeight);
  const drag = useRef({ startY: 0, startH: 0, moved: false });
  useEffect(() => {
    const onResize = () => setVh(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const sheetHeights = { peek: 176, half: Math.round(vh * 0.5), full: Math.round(vh * 0.92) };
  const currentH = dragH ?? sheetHeights[sheetState];
  // Map view: keep the sheet small so the map (and a venue's route) stays visible
  useEffect(() => {
    if (!isMobile) return;
    setSheetState('peek');
  }, [selectedVenueId, isMobile, mobileView]);

  const onHandleDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startY: e.clientY, startH: currentH, moved: false };
    setDragH(currentH);
  };
  const onHandleMove = (e) => {
    if (dragH === null) return;
    if (Math.abs(e.clientY - drag.current.startY) > 4) drag.current.moved = true;
    const next = drag.current.startH + (drag.current.startY - e.clientY);
    setDragH(Math.max(120, Math.min(next, sheetHeights.full)));
  };
  const onHandleUp = () => {
    if (dragH === null) return;
    const order = ['peek', 'half', 'full'];
    if (!drag.current.moved) {
      // a tap on the handle steps to the next height
      setSheetState(order[(order.indexOf(sheetState) + 1) % order.length]);
    } else {
      setSheetState(order.reduce((best, k) => (Math.abs(sheetHeights[k] - dragH) < Math.abs(sheetHeights[best] - dragH) ? k : best), 'half'));
    }
    setDragH(null);
  };

  // Desktop: drag the right edge to make the panel wider or narrower
  const sidebarRef = useRef(null);
  const [resizing, setResizing] = useState(false);
  const [handleHover, setHandleHover] = useState(false);
  const resizeStart = useRef({ x: 0, w: 0 });
  const clampWidth = (w) => Math.max(320, Math.min(w, Math.min(window.innerWidth * 0.8, 1000)));

  const onResizeDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeStart.current = { x: e.clientX, w: sidebarRef.current?.getBoundingClientRect().width || 400 };
    setResizing(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };
  const onResizeMove = (e) => {
    if (!resizing) return;
    onWidthChange?.(clampWidth(resizeStart.current.w + (e.clientX - resizeStart.current.x)));
  };
  const endResize = () => {
    if (!resizing) return;
    setResizing(false);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    onWidthCommit?.(sidebarRef.current?.getBoundingClientRect().width ?? null);
  };
  const onResizeKey = (e) => {
    const current = sidebarRef.current?.getBoundingClientRect().width || 400;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onWidthCommit?.(clampWidth(current + (e.key === 'ArrowRight' ? 24 : -24)));
    } else if (e.key === 'Home' || e.key === 'Escape') {
      onWidthCommit?.(null);
    }
  };

  const desktopStyle = {
    position: 'fixed',
    left: 0,
    top: 0,
    bottom: 0,
    width: width ? `${width}px` : 'min(30vw, 550px)',
    minWidth: '320px',
    maxWidth: '80vw',
    background: isDark ? '#0c0e17' : 'white',
    borderRight: isDark ? '1px solid #1e293b' : '1px solid #e2e8f0',
    transform: isOpen ? 'translateX(0)' : 'translateX(-100%)',
    transition: resizing ? 'none' : 'transform 0.3s ease',
    zIndex: 9999,
    display: 'flex',
    flexDirection: 'column',
    boxShadow: isDark ? '4px 0 20px rgba(0,0,0,0.5)' : '4px 0 12px rgba(0,0,0,0.08)',
    isolation: 'isolate'
  };
  const fullScreenStyle = {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    minWidth: 0,
    height: '100%',
    background: isDark ? '#0c0e17' : 'white',
    zIndex: 9999,
    display: 'flex',
    flexDirection: 'column',
    isolation: 'isolate',
    overflow: 'hidden'
  };
  const showMobileList = isMobile && mobileView === 'list';
  const showMobileSheet = isMobile && mobileView === 'map';

  const sheetStyle = {
    position: 'fixed',
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    minWidth: 0,
    height: currentH,
    background: isDark ? '#0c0e17' : 'white',
    borderTop: isDark ? '1px solid #1e293b' : '1px solid #e2e8f0',
    borderRadius: '20px 20px 0 0',
    transition: dragH === null ? 'height 0.25s ease' : 'none',
    zIndex: 9999,
    display: 'flex',
    flexDirection: 'column',
    boxShadow: isDark ? '0 -8px 30px rgba(0,0,0,0.6)' : '0 -8px 30px rgba(15,23,42,0.18)',
    isolation: 'isolate',
    overflow: 'hidden'
  };

  const venueLabel = placeType === 'custom' ? `“${searchQuery}”` : VENUE_TYPES.find((v) => v.id === placeType)?.label;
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

  const venueInfo = placeType === 'custom' ? CUSTOM_TYPE : VENUE_TYPES.find((v) => v.id === placeType);
  const sortLabel = sortBy !== 'default' ? SORT_OPTIONS.find((o) => o.id === sortBy)?.label : null;
  const slimBorder = isDark ? '#1e293b' : '#e2e8f0';
  const slimText = isDark ? '#f8fafc' : '#0f172a';
  const slimMuted = isDark ? '#94a3b8' : '#64748b';
  const slimAccent = isDark ? '#60a5fa' : '#2563eb';
  const slimLimit = [travelLabel, limitLabel, sortLabel].filter(Boolean).join(' · ');

  // The big header (title, who is who, share) scrolls away with the cards
  const headerBlock = (
    <>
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
          searchQuery={searchQuery}
          summary={[summary, sortLabel].filter(Boolean).join(' · ')}
          compact={isMobile}
          hideFilters={!isMobile}
          onOpenFilters={() => { track('filters_opened'); setPanelOpen(true); if (isMobile) setSheetState('full'); }}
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
            Showing {(currentPage - 1) * itemsPerPage + 1}–{Math.min(currentPage * itemsPerPage, totalResults)} of {totalResults}. {isMobile ? 'Tap a place for details.' : 'Hover a place to see it on the map.'}
          </div>
        )}
    </>
  );

  // The slim bar stays on top while the cards scroll (desktop)
  const slimBar = (
    <div style={{
      flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px',
      borderBottom: `1px solid ${slimBorder}`, background: isDark ? '#0c0e17' : 'white', zIndex: 6,
    }}>
      <button
        type="button"
        onClick={onToggle}
        aria-label="New search"
        title="New search"
        style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, padding: 0,
          borderRadius: '50%', background: 'none', border: `1px solid ${slimBorder}`, cursor: 'pointer', color: slimText, flexShrink: 0,
        }}
      >
        <ArrowLeft size={17} />
      </button>
      <button
        type="button"
        onClick={() => { track('filters_opened'); setPanelOpen(true); }}
        aria-haspopup="dialog"
        style={{
          flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderRadius: 12,
          cursor: 'pointer', textAlign: 'left', color: slimText,
          background: isDark ? '#111321' : '#f8fafc', border: `1px solid ${slimBorder}`,
        }}
      >
        <SlidersHorizontal size={16} style={{ color: slimAccent, flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          <strong style={{ fontWeight: 700 }}>{loading ? 'Searching…' : `${totalResults} ${venueInfo?.plural || 'places'}`}</strong>
          <span style={{ color: slimMuted }}>{' · '}{slimLimit}</span>
        </span>
        <span style={{ fontSize: 12, fontWeight: 600, color: slimAccent }}>Filters</span>
      </button>
    </div>
  );

  // The filters panel covers the list on desktop and the whole sheet on phones
  const filtersPanel = (
    <FiltersPanel
            isDark={isDark}
            onClose={() => setPanelOpen(false)}
            loading={loading}
            resultCount={totalResults}
            placeType={placeType}
            searchQuery={searchQuery}
            onApplyCustomSearch={onApplyCustomSearch}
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
            priceAvailable={priceAvailable}
            sortBy={sortBy}
            onSortChange={onSortChange}
    />
  );

  return (
    <>
      {/* Sidebar */}
      <div
        ref={sidebarRef}
        className="venue-results-sidebar"
        style={!isMobile ? desktopStyle : (showMobileList ? fullScreenStyle : sheetStyle)}
      >
        {/* Resize handle on the right edge (desktop) */}
        {!isMobile && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize the results panel. Drag, or use the left and right arrow keys. Double-click to reset."
            tabIndex={0}
            onPointerDown={onResizeDown}
            onPointerMove={onResizeMove}
            onPointerUp={endResize}
            onPointerCancel={endResize}
            onDoubleClick={() => onWidthCommit?.(null)}
            onKeyDown={onResizeKey}
            onMouseEnter={() => setHandleHover(true)}
            onMouseLeave={() => setHandleHover(false)}
            title="Drag to resize. Double-click to reset."
            style={{
              position: 'absolute', top: 0, bottom: 0, right: -8, width: 16, zIndex: 30,
              cursor: 'col-resize', touchAction: 'none',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <span style={{
              width: 6, height: 56, borderRadius: 999,
              background: resizing || handleHover ? '#2563eb' : (isDark ? '#475569' : '#94a3b8'),
              border: isDark ? '1px solid #0c0e17' : '1px solid #ffffff',
              boxShadow: '0 1px 4px rgba(0,0,0,0.25)',
              transition: 'background 0.15s',
            }} />
          </div>
        )}
        {/* Drag handle (phones, map view) */}
        {showMobileSheet && (
          <div
            onPointerDown={onHandleDown}
            onPointerMove={onHandleMove}
            onPointerUp={onHandleUp}
            onPointerCancel={onHandleUp}
            role="button"
            aria-label="Drag to resize the results. Tap to step through sizes."
            style={{ padding: '10px 0 8px', cursor: 'grab', touchAction: 'none', flexShrink: 0, display: 'flex', justifyContent: 'center' }}
          >
            <span style={{ width: 40, height: 5, borderRadius: 999, background: isDark ? '#475569' : '#cbd5e1' }} />
          </div>
        )}

        {panelOpen && isMobile && filtersPanel}

        {isMobile && headerBlock}
        {!isMobile && slimBar}

        {/* Venue list, with the filters panel opening over it */}
        <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {panelOpen && !isMobile && filtersPanel}
        <div
          ref={listContainerRef}
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: showMobileList ? '16px 12px 96px' : '16px 12px'
          }}
        >
          {!isMobile && <div style={{ margin: '-16px -12px 12px' }}>{headerBlock}</div>}
          {tipOpen && !loading && venues.length > 0 && (
            <div className="mm-tip" role="note">
              <p>
                {isMobile ? 'Tap a place to see its route on the map.' : 'Hover a place to see it on the map, or click it to see the route.'}
                {' '}Use <strong>Filters</strong> to change the place type, distance or sort.
              </p>
              <button type="button" onClick={dismissTip}>Got it</button>
            </div>
          )}

          {loading ? (
            <div role="status" aria-live="polite">
              <p style={{ margin: '0 4px 12px', fontSize: '13px', fontWeight: 600, color: isDark ? '#94a3b8' : '#64748b' }}>
                Checking travel times for each place. This can take a few seconds.
              </p>
              <VenueCardSkeleton />
              <VenueCardSkeleton />
              <VenueCardSkeleton />
            </div>
          ) : venues.length === 0 ? (
            <div style={{
              textAlign: 'center',
              padding: '40px 20px',
              color: isDark ? '#94a3b8' : '#64748b'
            }}>
              <p style={{ fontSize: '16px', fontWeight: 700, color: isDark ? '#f8fafc' : '#0f172a', margin: 0 }}>
                No places match yet
              </p>
              <p style={{ fontSize: '14px', marginTop: '8px', lineHeight: 1.5 }}>
                {searchMode === 'distance'
                  ? 'Try a larger distance, a different place type, or another way of travelling.'
                  : 'Try allowing a bigger travel time difference, or a different place type.'}
              </p>
              {searchMode === 'distance' && searchRadius < 10 && (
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
            <div className="mm-venue-grid">
            {venues.map((venue, index) => {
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
            })}
            </div>
          )}

          {/* Pagination - Scrollable */}
          {totalPages > 1 && !loading && (
            <div className="mm-tap" style={{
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
                  color: currentPage === 1 ? (isDark ? '#475569' : '#94a3b8') : '#2563eb',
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
                  color: currentPage === totalPages ? (isDark ? '#475569' : '#94a3b8') : '#2563eb',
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

      {/* Phones: switch between the list and the map */}
      {isMobile && (
        <button
          type="button"
          onClick={() => onMobileViewChange?.(mobileView === 'list' ? 'map' : 'list')}
          aria-label={mobileView === 'list' ? 'Show the map' : 'Show the list'}
          style={{
            position: 'fixed',
            left: '50%',
            transform: 'translateX(-50%)',
            bottom: showMobileList ? 24 : currentH + 14,
            transition: dragH === null ? 'bottom 0.25s ease' : 'none',
            zIndex: 10006,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            minHeight: 48,
            padding: '0 22px',
            border: '2px solid #ffffff',
            borderRadius: 999,
            background: '#2563eb',
            color: '#ffffff',
            fontSize: 15,
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.35)',
          }}
        >
          {mobileView === 'list' ? <MapIcon size={18} /> : <ListIcon size={18} />}
          {mobileView === 'list' ? 'Map view' : 'List view'}
        </button>
      )}
    </>
  );
};

export default VenueResultsSidebar;
