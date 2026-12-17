import { useState } from "react";
import { MapPinned, Navigation } from "lucide-react";
import type { LocationPayload } from "../types/messaging";

export function LocationMap({pin}: {pin: LocationPayload}) {
  const [visible,setVisible] = useState(false);
  const {lat,lng} = pin;
  const box = [Math.max(-180,lng-.009), Math.max(-90,lat-.006), Math.min(180,lng+.009), Math.min(90,lat+.006)];
  const url = "https://www.openstreetmap.org/export/embed.html?" + new URLSearchParams({
    bbox:box.join(","),layer:"mapnik",marker:lat+","+lng,
  });
  return <>
    {visible ? <iframe className="pin-map" src={url} loading="lazy" title="Shared location on OpenStreetMap" referrerPolicy="no-referrer"/> :
      <button type="button" className="pin-map pin-placeholder" onClick={() => setVisible(true)}>
        <MapPinned size={27}/><b>Show on map</b><small>Loads coordinates in OpenStreetMap</small>
      </button>}
    <div className="map-links">
      <a target="_blank" rel="noreferrer" href={"https://www.openstreetmap.org/?mlat="+lat+"&mlon="+lng+"#map=16/"+lat+"/"+lng}>Open map ↗</a>
      <a target="_blank" rel="noreferrer" href={"https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(lat+","+lng)}><Navigation size={14}/>Directions</a>
    </div>
  </>;
}
