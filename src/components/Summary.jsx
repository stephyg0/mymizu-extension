import React, { useState } from "react";
import { ShareButton } from "./Buttons/ShareButton";
import { RouteButton } from "./Buttons/RouteButton";

export const Summary = ({ data, setShareModal }) => {
  const description = data?.description && typeof data.description === "object" ? data.description : null;

  return (
    <div className="summary">
      <div className="title">
        {data.categoryId === 4 ? (
          <img className="pin" src="/public/images/map-pin-gold.svg" />
        ) : (
          <img className="pin" src="/public/images/map-pin.svg" />
        )}
        <h6>{data?.title}</h6>
      </div>
      <div className="description">
        {description &&
          Object.keys(description).map((name, index) => {
            const value = description[name];
            const content = Array.isArray(value) ? value.join(" • ") : Array.isArray(value?.join) ? value.join(" • ") : value;
            return (
              <p key={index}>
                {name}: {content || ""}
              </p>
            );
          })}
      </div>
      <div className="actionbuttons">
        <RouteButton latitude={data.latitude} longitude={data.longitude} id={data.id} />
        <ShareButton setShareModal={setShareModal} id={data.id} />
      </div>
    </div>
  );
};
