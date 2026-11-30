import React from 'react';

const MapControls = ({ 
  isSatellite, 
  is3D, 
  onToggleMapType, 
  onFullscreen,
  onFitAll,
  onZoomIn, 
  onZoomOut, 
  onToggle3D 
}) => {
  return (
    <>
      {/* Map Type Toggle - Positioned on Left */}
      <div className="map-controls-left">
        <div className="map-type-toggle">
          <button 
            className={`map-type-button ${!isSatellite ? 'active' : ''}`}
            onClick={() => isSatellite && onToggleMapType()}
          >
            Map
          </button>
          <button 
            className={`map-type-button ${isSatellite ? 'active' : ''}`}
            onClick={() => !isSatellite && onToggleMapType()}
          >
            Satellite
          </button>
        </div>
      </div>
    </>
  );
};
export default MapControls;
