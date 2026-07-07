import { useMemo } from 'react';
import type { FhlRow } from './fhlParser';
import { groupShipments } from './shipmentGrouper';
import { airportCoords } from './airportCoords';
import {
  ComposableMap,
  Geographies,
  Geography,
  Marker,
  Line
} from "react-simple-maps";

interface RoutingMapProps {
  rows: FhlRow[];
}

const geoUrl = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

export default function RoutingMap({ rows }: RoutingMapProps) {
  const mapData = useMemo(() => {
    const shipments = groupShipments(rows);
    const routes = new Map<string, { count: number, origin: string, dest: string }>();
    const missing = new Set<string>();
    
    shipments.forEach(s => {
      const o = s.origin || '???';
      const d = s.destination || '???';
      
      let missingCoords = false;
      if (!airportCoords[o]) { missing.add(o); missingCoords = true; }
      if (!airportCoords[d]) { missing.add(d); missingCoords = true; }
      
      if (missingCoords) return;
      
      const key = `${o}-${d}`;
      if (!routes.has(key)) {
        routes.set(key, { count: 0, origin: o, dest: d });
      }
      routes.get(key)!.count += 1;
    });

    const maxCount = Math.max(1, ...Array.from(routes.values()).map(r => r.count));

    return { routes: Array.from(routes.values()), maxCount, missingCodes: Array.from(missing).filter(c => c !== '???') };
  }, [rows]);

  const { routes, maxCount, missingCodes } = mapData;

  // Gather unique airports to draw markers
  const uniqueAirports = useMemo(() => {
    const airports = new Set<string>();
    routes.forEach(r => {
      airports.add(r.origin);
      airports.add(r.dest);
    });
    return Array.from(airports);
  }, [routes]);

  return (
    <section className="dashboardPanel full">
      <div className="tableHeader">
        <h2 className="panelTitle">🌍 Global Routing Map</h2>
      </div>
      
      {missingCodes.length > 0 && (
        <div style={{ margin: '20px', padding: '16px', background: 'var(--surface)', borderLeft: '4px solid #F59E0B', borderRadius: '4px' }}>
          <p style={{ margin: 0, color: 'var(--text-h)', fontWeight: 'bold' }}>⚠️ Missing Coordinates</p>
          <p style={{ margin: '8px 0 0 0', color: 'var(--text)' }}>
            The map is skipping some shipments because we lack GPS coordinates for the following airports: 
            <strong style={{ marginLeft: '8px', color: '#F59E0B' }}>{missingCodes.join(', ')}</strong>
          </p>
        </div>
      )}

      <div className="mapContainer" style={{ background: '#0a0a0a', padding: '20px', borderRadius: '12px', margin: '20px', overflow: 'hidden', position: 'relative' }}>
        {routes.length === 0 && missingCodes.length === 0 && (
          <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', color: 'rgba(255,255,255,0.4)', textAlign: 'center', zIndex: 10 }}>
            <div style={{ fontSize: '48px', marginBottom: '16px' }}>📡</div>
            <div style={{ fontSize: '18px' }}>No routes to display.</div>
            <div style={{ fontSize: '14px', marginTop: '8px' }}>Upload an .eml file to populate the map.</div>
          </div>
        )}
        
        <ComposableMap projection="geoMercator" projectionConfig={{ scale: 120 }}>
          <Geographies geography={geoUrl}>
            {({ geographies }) =>
              geographies.map((geo) => (
                <Geography 
                  key={geo.rsmKey} 
                  geography={geo} 
                  fill="#1E293B" 
                  stroke="#334155" 
                  strokeWidth={0.5} 
                  style={{
                    default: { outline: "none" },
                    hover: { fill: "#334155", outline: "none" },
                    pressed: { outline: "none" }
                  }}
                />
              ))
            }
          </Geographies>

          {routes.map((route) => {
            const oCoords = airportCoords[route.origin];
            const dCoords = airportCoords[route.dest];
            const intensity = 0.3 + (0.7 * (route.count / maxCount));
            const strokeWidth = 1 + (4 * (route.count / maxCount));

            return (
              <Line
                key={`${route.origin}-${route.dest}`}
                from={[oCoords.lon, oCoords.lat]}
                to={[dCoords.lon, dCoords.lat]}
                stroke="#10B981"
                strokeWidth={strokeWidth}
                strokeOpacity={intensity}
                strokeLinecap="round"
                className="routePath"
              />
            );
          })}

          {uniqueAirports.map(code => {
            const coords = airportCoords[code];
            return (
              <Marker key={code} coordinates={[coords.lon, coords.lat]}>
                <circle r={3} fill="#EF4444" />
                <text
                  textAnchor="middle"
                  y={-8}
                  style={{ fill: "#F8FAFC", fontSize: '10px', fontWeight: 'bold' }}
                >
                  {code}
                </text>
              </Marker>
            );
          })}
        </ComposableMap>
      </div>
    </section>
  );
}
