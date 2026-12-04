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
  {
    id: "match",
    label: "Match",
    icon: "✨",
    desc: "Personalidad dominante de cada barrio",
  },
  {
    id: "rent_eur_month",
    label: "Rent",
    icon: "💶",
    desc: "Alquiler mensual estimado (€/mes)",
    hint: "Verde = más asequible",
    stops: ["#22c55e", "#eab308", "#f97316", "#e85d4c"],
  },
  {
    id: "no2_ugm3",
    label: "Air NO₂",
    icon: "💨",
    desc: "Contaminación media NO₂ (µg/m³)",
    hint: "Azul/Verde = aire más limpio",
    stops: ["#06b6d4", "#22c55e", "#f59e0b", "#dc2626"],
  },
  {
    id: "noise_db",
    label: "Noise",
    icon: "🔊",
    desc: "Ruido ambiental ponderado (dB)",
    hint: "Azul = más silencioso",
    stops: ["#38bdf8", "#a855f7", "#ec4899", "#ef4444"],
  },
  {
    id: "incidents_total",
    label: "Incidents",
    icon: "🛡️",
    desc: "Incidentes anuales Guàrdia Urbana",
    hint: "Verde = menos incidentes",
    p95: true,
    stops: ["#10b981", "#eab308", "#f97316", "#b91c1c"],
  },
  {
    id: "transit_stations",
    label: "Transit",
    icon: "🚇",
    desc: "Accesos Metro, FGC, Tram y Renfe",
    hint: "Azul intenso = mejor conectado",
    p95: true,
    stops: ["#e2e8f0", "#7dd3fc", "#0284c7", "#0369a1"],
  },
  {
    id: "park_trees_count",
    label: "Green",
    icon: "🌿",
    desc: "Árboles en parques y jardines",
    hint: "Verde intenso = más zonas verdes",
    p95: true,
    stops: ["#e5e7eb", "#86efac", "#22c55e", "#15803d"],
  },
  {
    id: "cultural_events",
    label: "Culture",
    icon: "🎭",
    desc: "Eventos culturales registrados",
    hint: "Morado intenso = más actividad",
    p95: true,
    stops: ["#ede9fe", "#c084fc", "#9333ea", "#6d28d9"],
  },
  {
    id: "venues_active",
    label: "Venues",
    icon: "🍽️",
    desc: "Locales activos en planta baja",
    hint: "Ámbar intenso = más vida comercial",
    p95: true,
    stops: ["#fef3c7", "#fbbf24", "#d97706", "#b45309"],
  },
  {
    id: "avg_age",
    label: "Avg Age",
    icon: "👥",
    desc: "Edad media de residentes (2026)",
    hint: "Cian = más joven · Morado = mayor",
    stops: ["#06b6d4", "#22c55e", "#eab308", "#a855f7"],
  },
  {
    id: "huts_count",
    label: "Tourist",
    icon: "🧳",
    desc: "Pisos turísticos con licencia (HUTs)",
    hint: "Rosa intenso = más presión turística",
    p95: true,
    stops: ["#f3e8ff", "#c084fc", "#ec4899", "#e11d48"],
  },
  {
    id: "income_eur",
    label: "Income",
    icon: "💰",
    desc: "Renta disponible por persona (€/año)",
    hint: "Verde intenso = renta más alta",
    stops: ["#e2e8f0", "#86efac", "#16a34a", "#14532d"],
  },
];

const MATCH_LEGEND = [
  { id: "rich", label: "Rich", color: "#21b56a" },
  { id: "fun", label: "Fun", color: "#ff4fa3" },
  { id: "tourist", label: "Tourist", color: "#ff4b3e" },
  { id: "quiet", label: "Quiet", color: "#b6f25c" },
  { id: "local", label: "Local", color: "#2f80ed" },
  { id: "poor", label: "Budget", color: "#d9d3c7" },
];

const FILTER_MAP = Object.fromEntries(FILTERS.map((f) => [f.id, f]));

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function interpolateStops(t, stops) {
  const list = stops && stops.length >= 2 ? stops : ["#f4efe6", "#e85d4c"];
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (list.length - 1);
  const idx = Math.min(Math.floor(scaled), list.length - 2);
  const frac = scaled - idx;
  const [r1, g1, b1] = hexToRgb(list[idx]);
  const [r2, g2, b2] = hexToRgb(list[idx + 1]);
  const r = Math.round(r1 + (r2 - r1) * frac);
  const g = Math.round(g1 + (g2 - g1) * frac);
  const b = Math.round(b1 + (b2 - b1) * frac);
  return `rgb(${r}, ${g}, ${b})`;
}

const TONES = ["yellow", "pink", "mint", "blue", "orange"];
const TONE_COLOR = {
  yellow: "#ffe14a",
  pink: "#ff8fb8",
  mint: "#b6f25c",
  blue: "#8ecbff",
  orange: "#ffb15a",
};

function toneOf(id) {
  return TONES[Math.abs(Number(id)) % TONES.length];
}

function leanOf(id) {
  return (Math.abs(Number(id)) * 17) % 9 - 4;
}

function stickerImage(color) {
  const canvas = document.createElement("canvas");
  canvas.width = 12;
  canvas.height = 12;
  const pen = canvas.getContext("2d");
  pen.fillStyle = color;
  pen.fillRect(0, 0, 12, 12);
  return pen.getImageData(0, 0, 12, 12);
}

function ensureStickers(map) {
  TONES.forEach((tone) => {
    const id = `hl-${tone}`;
    if (!map.hasImage(id)) map.addImage(id, stickerImage(TONE_COLOR[tone]), { pixelRatio: 2 });
  });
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

function paintNeighborhoods(geojson, ranked, winnerId, layer, maxRent, district, focused) {
  const byId = new Map(ranked.map((barri) => [Number(barri.id), barri]));
  const values = ranked
    .map((barri) => Number(barri.db?.[layer]))
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b);
  const filterMeta = FILTER_MAP[layer] || {};
  const min = values.length ? values[0] : 0;
  const rawMax = values.length ? values[values.length - 1] : 1;
  // Use 95th percentile cap on heavily skewed counts so all 73 barrios show rich color contrast
  const p95Idx = Math.max(0, Math.floor((values.length - 1) * 0.94));
  const scaleMax = filterMeta.p95 && values.length > 5 ? Math.max(min + 1, values[p95Idx]) : rawMax;
  const stops = filterMeta.stops;
  const features = geojson.features.map((feat) => {
    const id = Number(feat.properties.codi_barri);
    const barri = byId.get(id);
    const persona = barri ? personality(barri).id : "local";
    const selected = id === Number(winnerId);
    const raw = Number(barri?.db?.[layer]);
    const overRent = maxRent < 2000 && Number(barri?.db?.rent_eur_month) > maxRent;
    const wrongDistrict = Boolean(district && feat.properties.nom_districte !== district);
    const muted = focused && !selected;
    const dimmed = !muted && (overRent || wrongDistrict);
    const share = scaleMax === min || !Number.isFinite(raw) ? 0.5 : (raw - min) / (scaleMax - min);
    const fillColor = muted
      ? "#c8c2b8"
      : dimmed
        ? "#e4e0d8"
        : layer === "match"
          ? FILL[persona] || "#d9d3c7"
          : interpolateStops(share, stops);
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
        fillOpacity: muted ? 0.9 : dimmed ? 0.2 : selected ? 0.84 : 0.56,
        showLabel: !muted,
        borderColor: selected ? "#141414" : "#ffffff",
        borderWidth: selected ? 3.2 : 1.2,
        vibeTag,
        rank: selected ? 0 : 40,
      },
      geometry: feat.geometry,
    };
  });
  const labels = features.filter((feature) => feature.properties.showLabel).map((feature) => ({
    type: "Feature",
    id: feature.id,
    properties: {
      codi_barri: feature.id,
      label: feature.properties.nom_barri,
      sticker: `hl-${toneOf(feature.id)}`,
      tilt: leanOf(feature.id),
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
    min,
    max: scaleMax,
    capped: filterMeta.p95 && rawMax > scaleMax,
  };
}

const SHORT_MONTHS = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];

function formatDateChip(isoDate) {
  if (!isoDate || isoDate.length < 10) return { day: "•", month: "BCN" };
  const [, m, d] = isoDate.split("-");
  const monthIdx = Number(m) - 1;
  return {
    day: d,
    month: SHORT_MONTHS[monthIdx] || m,
  };
}

function formatLongDate(isoDate) {
  if (!isoDate || isoDate.length < 10) return "";
  const [y, m, d] = isoDate.split("-");
  const monthIdx = Number(m) - 1;
  return `${Number(d)} ${SHORT_MONTHS[monthIdx]?.toLowerCase() || m} ${y}`;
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
  const settling = useRef(true);
  const landedZoom = useRef(14.6);
  const ctx = useRef({ ranked, profile, winner });
  ctx.current = { ranked, profile, winner };

  const [geojson, setGeojson] = useState(null);
  const [styleReady, setStyleReady] = useState(0);
  const [looking, setLooking] = useState(winner);
  const [line, setLine] = useState("");
  const [hover, setHover] = useState(null);
  const [mapError, setMapError] = useState("");
  const [exploring, setExploring] = useState(false);
  const [focusId, setFocusId] = useState(winner.id);
  const [layer, setLayer] = useState("match");
  const [maxRent, setMaxRent] = useState(2000);
  const [district, setDistrict] = useState("");
  const [near, setNear] = useState(() => around(winner.lat, winner.lng, ranked));
  const [plans, setPlans] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);

  useEffect(() => {
    if (!selectedEvent) return;
    const onKey = (e) => {
      if (e.key === "Escape") setSelectedEvent(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedEvent]);

  const districts = useMemo(() => {
    if (!geojson) return [];
    return Array.from(new Set(geojson.features.map((f) => f.properties.nom_districte))).sort();
  }, [geojson]);

  const painted = useMemo(
    () =>
      geojson
        ? paintNeighborhoods(geojson, ranked, focusId, layer, maxRent, district, !exploring)
        : null,
    [geojson, ranked, focusId, layer, maxRent, district, exploring]
  );
  const dataRef = useRef(painted);
  dataRef.current = painted;

  useEffect(() => {
    lookingName.current = winner.name;
    setLooking(winner);
    setFocusId(winner.id);
    setExploring(false);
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
    ensureStickers(map);
    const names = map.getLayer("barrios-names");
    const nameFont = names?.layout?.["text-font"];
    const alreadyLight = Array.isArray(nameFont) && nameFont[0] === "Noto Sans Regular" && names.layout?.["icon-image"];
    if (names && !alreadyLight) map.removeLayer("barrios-names");
    if (!map.getLayer("barrios-names")) {
      map.addLayer({
        id: "barrios-names",
        type: "symbol",
        source: "barrios-labels",
        layout: {
          "text-field": ["get", "label"],
          "text-transform": "lowercase",
          "text-size": ["interpolate", ["linear"], ["zoom"], 11, 12, 14, 15],
          "text-font": ["Noto Sans Regular"],
          "text-anchor": "center",
          "text-justify": "center",
          "text-padding": 6,
          "text-allow-overlap": false,
          "text-rotate": ["get", "tilt"],
          "text-rotation-alignment": "viewport",
          "icon-image": ["get", "sticker"],
          "icon-text-fit": "both",
          "icon-text-fit-padding": [3, 5, 2, 5],
          "icon-rotate": ["get", "tilt"],
          "icon-rotation-alignment": "viewport",
          "icon-allow-overlap": false,
          "symbol-sort-key": ["get", "rank"],
        },
        paint: {
          "text-color": "#141414",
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
        center: [2.17, 41.39],
        zoom: 9.8,
        minZoom: 9.4,
        maxZoom: 16.5,
        attributionControl: true,
        canvasContextAttributes: { failIfMajorPerformanceCaveat: false },
      });
    } catch (error) {
      setMapError(error instanceof Error ? error.message : "Map failed to start.");
      return;
    }
    map.addControl(new maplibregl.NavigationControl(), "bottom-right");
    map.on("moveend", () => {
      if (!settling.current || map.getZoom() < 13.8) return;
      settling.current = false;
      landedZoom.current = map.getZoom();
    });
    map.on("zoomend", () => {
      if (settling.current) return;
      if (map.getZoom() < landedZoom.current - 0.45) setExploring(true);
    });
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
        id,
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
      setFocusId(barri.id);
      setExploring(false);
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
    if (jump) {
      settling.current = true;
      map.jumpTo({ center: [2.17, 41.39], zoom: 9.8 });
    }
    map.flyTo({
      center: [barri.lng, barri.lat],
      zoom: jump ? 14.6 : 14.3,
      duration: jump ? 2200 : 700,
      curve: jump ? 1.95 : 1.35,
      essential: true,
    });
  }

  function go(barri) {
    const map = mapRef.current;
    if (!map) return;
    lookingName.current = barri.name;
    setLooking(barri);
    setFocusId(barri.id);
    setExploring(false);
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

  const activeFilter = FILTER_MAP[layer] || FILTERS[0];
  const legendGradient = activeFilter.stops
    ? `linear-gradient(90deg, ${activeFilter.stops.join(", ")})`
    : "linear-gradient(90deg, #f4efe6, #e85d4c)";

  return (
    <section className="hood">
      <header className={`hood-topbar${exploring ? " is-on" : ""}`}>
        <div className="hood-brand">
          <img src="/logo-idealisto.svg" alt="OnViuries" className="hood-logo" />
          <div>
            <strong>OnViuries</strong>
            <span>Barcelona</span>
          </div>
        </div>

        <nav className="hood-filter-pills" aria-label="Map layers">
          {FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              className={layer === filter.id ? "on" : ""}
              onClick={() => setLayer(filter.id)}
            >
              <span className="hood-pill-icon" aria-hidden="true">
                {filter.icon}
              </span>
              {filter.label}
            </button>
          ))}
        </nav>

        <div className="hood-topbar-controls">
          <label className="hood-rent">
            <span>{maxRent >= 2000 ? "Rent: any" : `≤ €${maxRent.toLocaleString("es-ES")}`}</span>
            <input
              type="range"
              min="750"
              max="2000"
              step="50"
              value={maxRent}
              onChange={(event) => setMaxRent(Number(event.target.value))}
            />
          </label>
          <select
            className="hood-district"
            value={district}
            onChange={(event) => setDistrict(event.target.value)}
            aria-label="Filter by district"
          >
            <option value="">All districts</option>
            {districts.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </header>

      <div className="hood-map">
        <div ref={host} className="hood-canvas" />
        {exploring && painted && (
          <div className="hood-legend">
            <div className="hood-legend-title">
              <span>{activeFilter.icon}</span>
              <strong>{activeFilter.label}</strong>
            </div>
            {layer === "match" ? (
              <div className="hood-match-legend">
                {MATCH_LEGEND.map((item) => (
                  <span key={item.id}>
                    <b style={{ background: item.color }} />
                    {item.label}
                  </span>
                ))}
              </div>
            ) : (
              <>
                <i style={{ background: legendGradient }} />
                <div className="hood-legend-scale">
                  <span>{formatField(layer, painted.min)}</span>
                  <span>
                    {formatField(layer, painted.max)}
                    {painted.capped ? "+" : ""}
                  </span>
                </div>
                {activeFilter.hint && <p className="hood-legend-hint">{activeFilter.hint}</p>}
              </>
            )}
          </div>
        )}
        {mapError && <p className="hood-map-error">{mapError}</p>}
        {hover && (
          <div className="hood-hover-card" style={{ left: hover.x + 14, top: Math.max(12, hover.y - 12) }}>
            <strong className={`hood-tag ${toneOf(hover.id || 0)}`}>{hover.name}</strong>
            {hover.tag && <span className={`hood-tag ${hover.tag}`}>{hover.tag}</span>}
            <em>{hover.district}</em>
            {(() => {
              const b = ranked.find((item) => item.name === hover.name);
              if (!b?.db) return null;
              const val = layer !== "match" ? formatField(layer, b.db[layer]) : `${figure(b.db.score, 1)}/100`;
              return (
                <div className="hood-hover-metric">
                  <span>{activeFilter.label}</span>
                  <strong>{val || "—"}</strong>
                </div>
              );
            })()}
          </div>
        )}
        {line && away && <p className="hood-toast">{line}</p>}
      </div>
      <aside className="hood-side">
        <header className="hood-detail-head">
          <h1>
            <span
              className={`hood-tag big ${toneOf(shown.id)}`}
              style={{ "--tilt": `${leanOf(shown.id)}deg` }}
            >
              {shown.name}
            </span>
          </h1>
          <p className="hood-real">
            {shown.district}
            {Number.isFinite(Number(detail?.score)) && (
              <span>
                #{detail.rank} · {figure(detail.score, 1)}
              </span>
            )}
          </p>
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
              {plans.length > 0 && (() => {
                const upcomingPlans = plans.filter((e) => e.isUpcoming);
                const pastPlans = plans.filter((e) => !e.isUpcoming);
                const renderEventCard = (event) => {
                  const chip = formatDateChip(event.when);
                  return (
                    <button
                      key={event.id}
                      type="button"
                      className={`hood-event-card${event.isUpcoming ? "" : " past"}`}
                      onClick={() => setSelectedEvent(event)}
                    >
                      <div
                        className={`hood-date-chip${event.free && event.isUpcoming ? " free" : ""}${
                          event.isUpcoming ? "" : " past"
                        }`}
                      >
                        <strong>{chip.day}</strong>
                        <span>{chip.month}</span>
                      </div>
                      <div className="hood-event-body">
                        <strong className="hood-event-title">{event.title}</strong>
                        <div className="hood-event-meta">
                          {event.category && <span>{event.category}</span>}
                          {event.isUpcoming && event.free && <em className="hood-free-badge">Gratis</em>}
                          {!event.isUpcoming && <em className="hood-past-badge">Pasado</em>}
                        </div>
                      </div>
                      <span className="hood-event-arrow" aria-hidden="true">›</span>
                    </button>
                  );
                };

                return (
                  <div className="hood-events-groups">
                    {upcomingPlans.length > 0 && (
                      <div>
                        <p className="hood-events-subhead upcoming">
                          Próximos ({upcomingPlans.length})
                        </p>
                        <div className="hood-event-list">{upcomingPlans.map(renderEventCard)}</div>
                      </div>
                    )}
                    {pastPlans.length > 0 && (
                      <div>
                        <p className="hood-events-subhead past">
                          Eventos pasados ({pastPlans.length})
                        </p>
                        <div className="hood-event-list">{pastPlans.map(renderEventCard)}</div>
                      </div>
                    )}
                  </div>
                );
              })()}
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

      {selectedEvent && (
        <div
          className="hood-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={selectedEvent.title}
          onClick={() => setSelectedEvent(null)}
        >
          <div className="hood-modal" onClick={(e) => e.stopPropagation()}>
            <div className="hood-modal-head">
              <div className="hood-modal-badges">
                {selectedEvent.isUpcoming ? (
                  <span className="hood-upcoming-badge">Próximo</span>
                ) : (
                  <span className="hood-past-badge">Evento pasado</span>
                )}
                {selectedEvent.category && (
                  <span className="hood-modal-cat">{selectedEvent.category}</span>
                )}
                {selectedEvent.free && <span className="hood-free-badge">Gratis</span>}
              </div>
              <button
                type="button"
                className="hood-modal-close"
                onClick={() => setSelectedEvent(null)}
                aria-label="Cerrar detalles"
              >
                ✕
              </button>
            </div>

            <h2 className="hood-modal-title">{selectedEvent.title}</h2>
            <p className="hood-modal-barrio">
              {shown.name} · {shown.district}
            </p>

            <dl className="hood-modal-details">
              {selectedEvent.when && (
                <div>
                  <dt>📅 Fecha</dt>
                  <dd>
                    {formatLongDate(selectedEvent.when)}
                    {selectedEvent.end && selectedEvent.end !== selectedEvent.when
                      ? ` → ${formatLongDate(selectedEvent.end)}`
                      : ""}
                  </dd>
                </div>
              )}
              {selectedEvent.venue && (
                <div>
                  <dt>📍 Espacio</dt>
                  <dd>{selectedEvent.venue}</dd>
                </div>
              )}
              {selectedEvent.address && (
                <div>
                  <dt>🗺️ Dirección</dt>
                  <dd>{selectedEvent.address}</dd>
                </div>
              )}
              {(selectedEvent.price || selectedEvent.free) && (
                <div>
                  <dt>🎟️ Entrada</dt>
                  <dd>{selectedEvent.price || "Entrada gratuita"}</dd>
                </div>
              )}
            </dl>

            <div className="hood-modal-actions">
              {selectedEvent.url && (
                <a
                  href={selectedEvent.url}
                  target="_blank"
                  rel="noreferrer"
                  className="hood-modal-link"
                >
                  Ver ficha oficial ↗
                </a>
              )}
              <button
                type="button"
                className="hood-modal-btn"
                onClick={() => setSelectedEvent(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
