import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-csp-worker.js?url";
import { pokeLine } from "./labels.js";
import { personality } from "./model.js";
import { loadBarrioEvents } from "./city.js";

maplibregl.setWorkerUrl(workerUrl);

const SCORE_ROWS = [
  ["score_price", "Affordable rent"],
  ["score_pollution", "Air"],
  ["score_noise", "Quiet"],
  ["score_safety", "Safety"],
  ["score_transit", "Transit"],
  ["score_green", "Green"],
  ["score_culture", "Culture"],
  ["score_venues", "Shops"],
];

function figure(value, digits = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("es-ES", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
}

const FIELD_KEYS = [
  "income_eur",
  "rent_eur_month",
  "noise_db",
  "no2_ugm3",
  "incidents_total",
  "huts_count",
  "venues_nightlife",
  "venues_active",
  "parks_count",
  "park_trees_count",
  "cultural_events",
  "transit_stations",
  "population",
  "avg_age",
];

function formatField(key, value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  if (key === "income_eur" || key === "rent_eur_month") {
    return `€${Math.round(n).toLocaleString("es-ES")}`;
  }
  if (key === "noise_db") return `${n.toFixed(1)} dB`;
  if (key === "no2_ugm3") return `${n.toFixed(1)} µg/m³`;
  if (key === "avg_age") return n.toFixed(1);
  return Math.round(n).toLocaleString("es-ES");
}

const MAP_STYLE = "https://tiles.openfreemap.org/styles/positron";

const FILTERS = [
  { id: "match", label: "match" },
  { id: "income_eur" },
  { id: "rent_eur_month" },
  { id: "no2_ugm3" },
  { id: "noise_db" },
  { id: "incidents_total" },
  { id: "transit_stations" },
  { id: "park_trees_count" },
  { id: "cultural_events" },
  { id: "venues_active" },
  { id: "venues_nightlife" },
  { id: "parks_count" },
  { id: "population" },
  { id: "avg_age" },
  { id: "huts_count" },
];

function tint(t) {
  const clamped = Math.max(0, Math.min(1, t));
  const light = [244, 239, 230];
  const deep = [232, 93, 76];
  const mixed = light.map((channel, index) => Math.round(channel + (deep[index] - channel) * clamped));
  return `rgb(${mixed[0]}, ${mixed[1]}, ${mixed[2]})`;
}

const FILL = {
  rich: "#21b56a",
  poor: "#d9d3c7",
  fun: "#ff4fa3",
  tourist: "#ff4b3e",
  quiet: "#b6f25c",
  local: "#2f80ed",
};

function around(lat, lng, list) {
  return list
    .slice()
    .sort((a, b) => {
      const da = (a.lat - lat) ** 2 + (a.lng - lng) ** 2;
      const db = (b.lat - lat) ** 2 + (b.lng - lng) ** 2;
      return da - db;
    })
    .slice(0, 6);
}

function paintNeighborhoods(geojson, ranked, winnerId, layer, maxRent) {
  const byId = new Map(ranked.map((barri) => [Number(barri.id), barri]));
  const values = ranked
    .map((barri) => Number(barri.db?.[layer]))
    .filter((value) => Number.isFinite(value));
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 1;
  const features = geojson.features.map((feat) => {
    const id = Number(feat.properties.codi_barri);
    const barri = byId.get(id);
    const persona = barri ? personality(barri).id : "local";
    const selected = id === Number(winnerId);
    const raw = Number(barri?.db?.[layer]);
    const overRent = maxRent < 2000 && Number(barri?.db?.rent_eur_month) > maxRent;
    const share = max === min || !Number.isFinite(raw) ? 0.5 : (raw - min) / (max - min);
    const fillColor = overRent
      ? "#e4e0d8"
      : layer === "match"
        ? FILL[persona] || "#d9d3c7"
        : tint(share);
    const vibeTag = layer === "match" ? persona : formatField(layer, raw) || persona;
    return {
      type: "Feature",
      id,
      properties: {
        codi_barri: id,
        nom_barri: feat.properties.nom_barri,
        nom_districte: feat.properties.nom_districte,
        centroid_lat: feat.properties.centroid_lat,
        centroid_lng: feat.properties.centroid_lng,
        fillColor,
        fillOpacity: overRent ? 0.22 : selected ? 0.72 : 0.55,
        borderColor: selected ? "#141414" : "#ffffff",
        borderWidth: selected ? 3.2 : 1.2,
        vibeTag,
        rank: selected ? 0 : 40,
      },
      geometry: feat.geometry,
    };
  });
  const labels = features.map((feature) => ({
    type: "Feature",
    id: feature.id,
      properties: {
        codi_barri: feature.id,
        label: `${feature.properties.nom_barri}\n${feature.properties.vibeTag}`,
        halo: feature.properties.fillColor,
        rank: feature.properties.rank,
      },
    geometry: {
      type: "Point",
      coordinates: [feature.properties.centroid_lng, feature.properties.centroid_lat],
    },
  }));
  return {
    polygons: { type: "FeatureCollection", features },
    labels: { type: "FeatureCollection", features: labels },
  };
}

export default function HoodScreen({
  winner,
  ranked,
  profile,
  picks,
  note,
  onWrapped,
  onRestart,
}) {
  const host = useRef(null);
  const mapRef = useRef(null);
  const hoveredId = useRef(null);
  const ready = useRef(false);
  const lookingName = useRef(winner.name);
  const ctx = useRef({ ranked, profile, winner });
  ctx.current = { ranked, profile, winner };

  const [geojson, setGeojson] = useState(null);
  const [styleReady, setStyleReady] = useState(0);
  const [looking, setLooking] = useState(winner);
  const [line, setLine] = useState("");
  const [hover, setHover] = useState(null);
  const [mapError, setMapError] = useState("");
  const [layer, setLayer] = useState("match");
  const [maxRent, setMaxRent] = useState(2000);
  const [near, setNear] = useState(() => around(winner.lat, winner.lng, ranked));
  const [plans, setPlans] = useState([]);

  const painted = useMemo(
    () => (geojson ? paintNeighborhoods(geojson, ranked, winner.id, layer, maxRent) : null),
    [geojson, ranked, winner.id, layer, maxRent]
  );
  const dataRef = useRef(painted);
  dataRef.current = painted;

  useEffect(() => {
    lookingName.current = winner.name;
    setLooking(winner);
    setLine("");
    setHover(null);
    setNear(around(winner.lat, winner.lng, ranked));
  }, [winner, ranked]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/barrios/geojson")
      .then((response) => response.json())
      .then((data) => {
        if (!cancelled) setGeojson(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  function attach(map) {
    const data = dataRef.current;
    if (!data || !map.getStyle()) return;
    const layers = map.getStyle().layers || [];
    let before;
    for (const layer of layers) {
      if (layer.type === "symbol") {
        before = layer.id;
        break;
      }
    }
    if (!map.getSource("barrios")) {
      map.addSource("barrios", { type: "geojson", data: data.polygons, promoteId: "codi_barri" });
    } else {
      map.getSource("barrios").setData(data.polygons);
    }
    if (!map.getSource("barrios-labels")) {
      map.addSource("barrios-labels", { type: "geojson", data: data.labels });
    } else {
      map.getSource("barrios-labels").setData(data.labels);
    }
    if (!map.getLayer("barrios-fill")) {
      map.addLayer(
        {
          id: "barrios-fill",
          type: "fill",
          source: "barrios",
          paint: {
            "fill-color": ["get", "fillColor"],
            "fill-opacity": [
              "case",
              ["boolean", ["feature-state", "hover"], false],
              0.78,
              ["get", "fillOpacity"],
            ],
          },
        },
        before
      );
    }
    if (!map.getLayer("barrios-line")) {
      map.addLayer(
        {
          id: "barrios-line",
          type: "line",
          source: "barrios",
          paint: {
            "line-color": [
              "case",
              ["boolean", ["feature-state", "hover"], false],
              "#141414",
              ["get", "borderColor"],
            ],
            "line-width": [
              "case",
              ["boolean", ["feature-state", "hover"], false],
              3,
              ["get", "borderWidth"],
            ],
          },
        },
        before
      );
    }
    if (!map.getLayer("barrios-names")) {
      map.addLayer({
        id: "barrios-names",
        type: "symbol",
        source: "barrios-labels",
        layout: {
          "text-field": ["get", "label"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 11, 10, 13, 12, 15, 13.5],
          "text-font": ["Noto Sans Bold"],
          "text-anchor": "center",
          "text-justify": "center",
          "text-padding": 4,
          "text-allow-overlap": false,
          "symbol-sort-key": ["get", "rank"],
        },
        paint: {
          "text-color": "#141414",
          "text-halo-color": ["get", "halo"],
          "text-halo-width": 5,
          "text-halo-blur": 0.2,
        },
      });
    }
  }

  useEffect(() => {
    if (!host.current || mapRef.current) return;
    let map;
    try {
      map = new maplibregl.Map({
        container: host.current,
        style: MAP_STYLE,
        center: [2.154, 41.39],
        zoom: 11.2,
        minZoom: 10.8,
        maxZoom: 16.5,
        attributionControl: true,
        canvasContextAttributes: { failIfMajorPerformanceCaveat: false },
      });
    } catch (error) {
      setMapError(error instanceof Error ? error.message : "Map failed to start.");
      return;
    }
    map.addControl(new maplibregl.NavigationControl(), "bottom-right");
    map.on("style.load", () => {
      attach(map);
      map.resize();
      ready.current = true;
      setStyleReady((value) => value + 1);
    });
    map.on("mousemove", "barrios-fill", (event) => {
      const feature = event.features?.[0];
      if (!feature) return;
      map.getCanvas().style.cursor = "pointer";
      const id = Number(feature.id ?? feature.properties.codi_barri);
      if (hoveredId.current !== null && hoveredId.current !== id) {
        map.setFeatureState({ source: "barrios", id: hoveredId.current }, { hover: false });
      }
      hoveredId.current = id;
      map.setFeatureState({ source: "barrios", id }, { hover: true });
      const barri = ctx.current.ranked.find((item) => Number(item.id) === id);
      const name = feature.properties.nom_barri;
      setHover({
        x: event.point.x,
        y: event.point.y,
        name,
        district: feature.properties.nom_districte,
        tag: barri ? personality(barri).id : "",
      });
      if (!barri || barri.name === lookingName.current) return;
      lookingName.current = barri.name;
      setLooking(barri);
      setNear(around(barri.lat, barri.lng, ctx.current.ranked));
      setLine(pokeLine(barri, ctx.current.profile, ctx.current.winner));
    });
    map.on("mouseleave", "barrios-fill", () => {
      map.getCanvas().style.cursor = "";
      if (hoveredId.current !== null) {
        map.setFeatureState({ source: "barrios", id: hoveredId.current }, { hover: false });
        hoveredId.current = null;
      }
      setHover(null);
    });
    map.on("click", "barrios-fill", (event) => {
      const feature = event.features?.[0];
      if (!feature) return;
      const id = Number(feature.id ?? feature.properties.codi_barri);
      const barri = ctx.current.ranked.find((item) => Number(item.id) === id);
      if (!barri) return;
      lookingName.current = barri.name;
      setLooking(barri);
      setNear(around(barri.lat, barri.lng, ctx.current.ranked));
      setLine(pokeLine(barri, ctx.current.profile, ctx.current.winner));
      fly(map, barri);
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      ready.current = false;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !painted || !ready.current) return;
    attach(map);
  }, [painted, styleReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready.current || !Number.isFinite(winner.lng)) return;
    fly(map, winner, true);
  }, [winner.id, styleReady]);

  function fly(map, barri, jump) {
    if (!Number.isFinite(barri.lng) || !Number.isFinite(barri.lat)) return;
    map.resize();
    map.flyTo({
      center: [barri.lng, barri.lat],
      zoom: jump ? 13.7 : Math.max(map.getZoom(), 13.2),
      duration: jump ? 1200 : 650,
      curve: 1.45,
      essential: true,
    });
  }

  function go(barri) {
    const map = mapRef.current;
    if (!map) return;
    lookingName.current = barri.name;
    setLooking(barri);
    setLine(pokeLine(barri, profile, winner));
    fly(map, barri);
  }

  const shown = looking.db ? looking : winner;
  const away = looking.name !== winner.name;
  const detail = shown.db || null;

  useEffect(() => {
    let cancelled = false;
    loadBarrioEvents(shown.id)
      .then((list) => {
        if (!cancelled) setPlans(list);
      })
      .catch(() => {
        if (!cancelled) setPlans([]);
      });
    return () => {
      cancelled = true;
    };
  }, [shown.id]);

  return (
    <section className="hood">
      <div className="hood-map">
        <div className="hood-filters">
          {FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              className={layer === filter.id ? "on" : ""}
              onClick={() => setLayer(filter.id)}
            >
              {filter.label || filter.id}
            </button>
          ))}
          <label className="hood-rent">
            <span>{maxRent >= 2000 ? "rent any" : `rent ≤ €${maxRent.toLocaleString("es-ES")}`}</span>
            <input
              type="range"
              min="750"
              max="2000"
              step="50"
              value={maxRent}
              onChange={(event) => setMaxRent(Number(event.target.value))}
            />
          </label>
          {layer !== "match" && (
            <p className="hood-legend">
              <span>low</span>
              <i />
              <span>high</span>
            </p>
          )}
        </div>
        <div ref={host} className="hood-canvas" />
        {mapError && <p className="hood-map-error">{mapError}</p>}
        {hover && (
          <div className="hood-hover-card" style={{ left: hover.x + 14, top: Math.max(12, hover.y - 12) }}>
            <strong>{hover.name}</strong>
            {hover.tag && <span className={`hood-tag ${hover.tag}`}>{hover.tag}</span>}
            <em>{hover.district}</em>
          </div>
        )}
        {line && away && <p className="hood-toast">{line}</p>}
      </div>
      <aside className="hood-side">
        <header className="hood-detail-head">
          {Number.isFinite(Number(detail?.score)) && (
            <p className="hood-kicker">
              #{detail.rank} · {figure(detail.score, 1)}/100
            </p>
          )}
          <h1>{shown.name}</h1>
          <p className="hood-real">{shown.district}</p>
        </header>
        {detail && (
          <>
            <div className="hood-kpis">
              <article>
                <span>Estimated rent</span>
                <strong>{figure(detail.rent_eur_month)} €/m</strong>
                <em>Income {figure(detail.income_eur)} €</em>
              </article>
              <article>
                <span>NO₂</span>
                <strong>{figure(detail.no2_ugm3, 1)} µg/m³</strong>
                <em>Noise {figure(detail.noise_db, 1)} dB</em>
              </article>
              <article>
                <span>Transit</span>
                <strong>{figure(detail.transit_stations)} stops</strong>
                <em>Metro, FGC, Tram, Renfe</em>
              </article>
              <article>
                <span>Parks</span>
                <strong>{figure(detail.parks_count)}</strong>
                <em>{figure(detail.park_trees_count)} park trees</em>
              </article>
              <article>
                <span>Ground-floor venues</span>
                <strong>{figure(detail.venues_active)} active</strong>
                <em>
                  {figure(detail.venues_food_drink)} food · {figure(detail.venues_nightlife)} nightlife
                </em>
              </article>
              <article>
                <span>Incidents</span>
                <strong>{figure(detail.incidents_total)}</strong>
                <em>{figure(detail.huts_count)} tourist homes</em>
              </article>
            </div>

            <section className="hood-card">
              <div className="hood-card-top">
                <span>Residents</span>
                <strong>{figure(detail.avg_age, 1)} years</strong>
              </div>
              <p>Population {figure(detail.population)}</p>
              <div className="hood-ages">
                <p>
                  <span>Under 15</span>
                  <strong>{figure(detail.pct_under_15, 1)}%</strong>
                </p>
                <p>
                  <span>20–34</span>
                  <strong>{figure(detail.pct_young_20_34, 1)}%</strong>
                </p>
                <p>
                  <span>65 and over</span>
                  <strong>{figure(detail.pct_senior_65_plus, 1)}%</strong>
                </p>
              </div>
            </section>

            <section className="hood-card">
              <div className="hood-card-top">
                <span>Cultural agenda</span>
                <strong>{figure(detail.cultural_events)} events</strong>
              </div>
              {Array.isArray(detail.top_event_types) && detail.top_event_types.length > 0 && (
                <div className="hood-pills">
                  {detail.top_event_types.map((item) => (
                    <span key={item.category}>
                      {item.category} ({item.count})
                    </span>
                  ))}
                </div>
              )}
              {plans.length > 0 && (
                <ul className="hood-plans">
                  {plans.map((event) => (
                    <li key={event.id}>
                      <strong>{event.title}</strong>
                      <span>
                        {event.when}
                        {event.end && event.end !== event.when ? ` → ${event.end}` : ""}
                        {event.category ? ` · ${event.category}` : ""}
                      </span>
                      {event.place && <span>{event.place}</span>}
                      {(event.price || event.free) && <span>{event.free ? "Free" : event.price}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <p className="hood-kicker">Score breakdown</p>
              <ul className="hood-scores">
                {SCORE_ROWS.map(([key, label]) => {
                  const value = Number(detail[key]);
                  if (!Number.isFinite(value)) return null;
                  return (
                    <li key={key}>
                      <div>
                        <span>{label}</span>
                        <strong>{figure(value, 0)}/100</strong>
                      </div>
                      <i>
                        <b style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
                      </i>
                    </li>
                  );
                })}
              </ul>
            </section>
          </>
        )}
        <button className="ghost" onClick={onRestart}>
          Again
        </button>
      </aside>
    </section>
  );
}
