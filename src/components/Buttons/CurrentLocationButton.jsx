import React from "react";

const CurrentLocationButton = ({ onClick }) => {
  return (
    <button
      id="current_location_button"
      className="current-location-button"
      onClick={onClick}
      type="button"
      aria-label="Find my location and route to nearest refill station"
      title="Find nearest refill station"
    >
      <span className="bi bi-cursor current-location-button-icon" aria-hidden="true" />
      <img src="/public/images/Im_here.png" alt="" className="current-location-button-image" />
    </button>
  );
};

export default CurrentLocationButton;
