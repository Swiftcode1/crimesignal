"use client";

import dynamic from "next/dynamic";
import type { MapViewProps } from "./MapView";

// Leaflet requires window; load only on the client.
const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => (
    <div
      className="flex items-center justify-center"
      style={{ height: "100%", color: "#8a96a8", fontSize: 13 }}
    >
      Loading tactical map…
    </div>
  ),
});

export default function MapWrapper(props: MapViewProps) {
  return <MapView {...props} />;
}
