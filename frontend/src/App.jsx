import React, { useEffect, useMemo, useState } from 'react'
import {
  Award,
  Euro,
  Wind,
  Volume2,
  Shield,
  Building2,
  TrainFront,
  Trees,
  Sparkles,
  Store,
  Users,
  Play,
  Pause,
  Database,
  SlidersHorizontal,
} from 'lucide-react'
import MapView from './components/MapView'
import BarrioDrawer from './components/BarrioDrawer'
import {
  ENABLE_HISTORY,
  LAYERS,
  PRESETS,
  computeScoredBarrios,
  scoreBadgeStyle,
} from './utils/scales'

const LAYER_ICONS = {
  score: Award,
  rent_eur_month: Euro,
  no2_ugm3: Wind,
  noise_db: Volume2,
  incidents_total: Shield,
  transit_stations: TrainFront,
  park_trees_count: Trees,
  cultural_events: Sparkles,
  venues_active: Store,
  avg_age: Users,
  huts_count: Building2,
}

const SLIDER_CONFIG = [
  { key: 'price', label: 'Precio asequible', icon: Euro, color: '#22c55e' },
  { key: 'pollution', label: 'Aire limpio (NO₂)', icon: Wind, color: '#06b6d4' },
  { key: 'noise', label: 'Poco ruido', icon: Volume2, color: '#a855f7' },
  { key: 'safety', label: 'Seguridad (GUB)', icon: Shield, color: '#f59e0b' },
  { key: 'transit', label: 'Transporte público', icon: TrainFront, color: '#38bdf8' },
  { key: 'green', label: 'Zonas verdes', icon: Trees, color: '#4ade80' },
  { key: 'culture', label: 'Agenda cultural', icon: Sparkles, color: '#c084fc' },
  { key: 'venues', label: 'Locales y comercio', icon: Store, color: '#fbbf24' },
]

export default function App() {
  const [meta, setMeta] = useState(null)
  const [geojson, setGeojson] = useState(null)
  const [metricsByYear, setMetricsByYear] = useState(null)
  const [error, setError] = useState(null)

  const [activeLayer, setActiveLayer] = useState('score')
  const [year, setYear] = useState(2024)
  const [isPlaying, setIsPlaying] = useState(false)

  const [weights, setWeights] = useState(PRESETS[0].weights)
  const [maxRent, setMaxRent] = useState(2000)
  const [selectedDistrict, setSelectedDistrict] = useState('')
  const [selectedBarrioId, setSelectedBarrioId] = useState(null)

  useEffect(() => {
    Promise.all([
      fetch('/api/meta').then((r) => {
        if (!r.ok) throw new Error('Error cargando /api/meta')
        return r.json()
      }),
      fetch('/api/barrios/geojson').then((r) => {
        if (!r.ok) throw new Error('Error cargando /api/barrios/geojson')
        return r.json()
      }),
      fetch('/api/metrics/all').then((r) => {
        if (!r.ok) throw new Error('Error cargando /api/metrics/all')
        return r.json()
      }),
    ])
      .then(([metaData, geoData, metricsData]) => {
        setMeta(metaData)
        setGeojson(geoData)
        setMetricsByYear(metricsData.by_year)
        const yrs = metaData.years || [2024]
        setYear(yrs[yrs.length - 1])
      })
      .catch((err) => {
        setError(err.message)
      })
  }, [])

  // Historical playback animation loop (active only when ENABLE_HISTORY is true)
  useEffect(() => {
    if (!ENABLE_HISTORY || !isPlaying || !meta?.years?.length) return
    const years = meta.years
    const timer = setInterval(() => {
      setYear((prev) => {
        const idx = years.indexOf(prev)
        return years[(idx + 1) % years.length]
      })
    }, 1100)
    return () => clearInterval(timer)
  }, [isPlaying, meta])

  const districts = useMemo(() => {
    if (!geojson) return []
    const set = new Set(geojson.features.map((f) => f.properties.nom_districte))
    return Array.from(set).sort()
  }, [geojson])

  const rankedList = useMemo(() => {
    if (!metricsByYear || !meta) return []
    const yearMap = metricsByYear[String(year)]
    return computeScoredBarrios(
      yearMap,
      meta.bounds,
      weights,
      maxRent < 2000 ? maxRent : null,
      selectedDistrict || null
    )
  }, [metricsByYear, meta, year, weights, maxRent, selectedDistrict])

  const scoredMap = useMemo(() => {
    const m = {}
    for (const item of rankedList) {
      m[item.codi_barri] = item
    }
    return m
  }, [rankedList])

  const selectedBarrioRec = selectedBarrioId ? scoredMap[selectedBarrioId] : null
  const cityAvgCurrent = meta?.city_averages?.find((c) => c.year === year)

  if (error) {
    return (
      <div className="loading-screen">
        <h2>No se pudo conectar con el backend</h2>
        <p style={{ color: '#94a3b8', fontSize: 13 }}>{error}</p>
        <p style={{ color: '#64748b', fontSize: 12 }}>
          Asegúrate de tener corriendo FastAPI en el puerto 8000 y la base SQLite generada.
        </p>
      </div>
    )
  }

  if (!meta || !geojson || !metricsByYear) {
    return (
      <div className="loading-screen">
        <img
          src="/logo-idealisto.svg"
          alt="idealisto"
          style={{ width: 56, height: 56, borderRadius: 12 }}
        />
        <div style={{ fontWeight: 800, fontSize: 18 }}>idealisto</div>
        <div style={{ fontSize: 12, color: '#94a3b8' }}>
          Busca tu idea y listo · Cargando los 73 barrios de Barcelona...
        </div>
      </div>
    )
  }

  const years = meta.years

  return (
    <div className="app-shell">
      {/* Top Navigation & Layer Switcher */}
      <header className="topbar">
        <div className="brand">
          <img
            src="/logo-idealisto.svg"
            alt="idealisto logo"
            style={{
              width: 36,
              height: 36,
              borderRadius: 9,
              boxShadow: '0 4px 14px rgba(222, 242, 98, 0.28)',
              flexShrink: 0,
            }}
          />
          <div>
            <div className="brand-title" style={{ color: '#DEF262', fontSize: 16 }}>
              idealisto
            </div>
            <div className="brand-sub">Busca tu idea y listo</div>
          </div>
        </div>

        <nav className="layer-pills" aria-label="Capas del mapa">
          {Object.values(LAYERS).map((layer) => {
            const Icon = LAYER_ICONS[layer.id] || Award
            return (
              <button
                key={layer.id}
                className={`layer-pill ${activeLayer === layer.id ? 'active' : ''}`}
                onClick={() => setActiveLayer(layer.id)}
              >
                <Icon size={14} />
                {layer.label}
              </button>
            )
          })}
        </nav>

        <div className="db-badge" title="Datos pre-descargados de Open Data BCN y Generalitat en SQLite local">
          <span className="db-dot" />
          <Database size={12} />
          <span>SQLite local · {meta.barrios_count} barrios</span>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="workspace">
        {/* Left Recommender Sidebar */}
        <aside className="sidebar">
          <div className="sidebar-section" style={{ maxHeight: '55%', overflowY: 'auto' }}>
            <div className="section-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <SlidersHorizontal size={13} />
                Tus prioridades
              </span>
              <span style={{ fontSize: 10, color: '#64748b' }}>8 dimensiones</span>
            </div>

            <div className="preset-grid">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  className="preset-btn"
                  onClick={() => {
                    setWeights(p.weights)
                    setActiveLayer('score')
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {SLIDER_CONFIG.map(({ key, label, icon: Icon, color }) => (
              <div key={key} className="slider-row">
                <div className="slider-header">
                  <span className="slider-label">
                    <Icon size={13} color={color} /> {label}
                  </span>
                  <span className="slider-val">{weights[key]}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={weights[key]}
                  onChange={(e) => setWeights({ ...weights, [key]: Number(e.target.value) })}
                />
              </div>
            ))}

            <div
              className="slider-row"
              style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(148,163,184,0.12)' }}
            >
              <div className="slider-header">
                <span className="slider-label">Presupuesto máx. alquiler</span>
                <span className="slider-val">
                  {maxRent >= 2000 ? 'Sin límite' : `${maxRent.toLocaleString('es-ES')} €/mes`}
                </span>
              </div>
              <input
                type="range"
                min="750"
                max="2000"
                step="50"
                value={maxRent}
                onChange={(e) => setMaxRent(Number(e.target.value))}
              />
            </div>

            <div style={{ marginTop: 8 }}>
              <select
                className="select-input"
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
              >
                <option value="">Todos los distritos (10)</option>
                {districts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="sidebar-section" style={{ paddingBottom: 8, borderBottom: 'none' }}>
            <div className="section-title" style={{ marginBottom: 0 }}>
              <span>Top barrios recomendados</span>
              <span>{rankedList.filter((r) => r.eligible).length} elegibles</span>
            </div>
          </div>

          <div className="ranking-list">
            {rankedList.map((item) => (
              <div
                key={item.codi_barri}
                className={`ranking-card ${selectedBarrioId === item.codi_barri ? 'selected' : ''} ${
                  !item.eligible ? 'over-budget' : ''
                }`}
                onClick={() => setSelectedBarrioId(item.codi_barri)}
              >
                <div className="ranking-top">
                  <div className="rank-left">
                    <span className={`rank-num ${item.eligible && item.rank <= 3 ? 'top3' : ''}`}>
                      {item.rank}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div className="rank-name">{item.nom_barri}</div>
                      <div className="rank-district">{item.nom_districte}</div>
                    </div>
                  </div>
                  <span className="score-pill" style={scoreBadgeStyle(item.score)}>
                    {item.score.toFixed(1)}
                  </span>
                </div>

                <div className="rank-metrics">
                  <span className="rank-chip">
                    {Math.round(item.rent_eur_month).toLocaleString('es-ES')} €/m
                  </span>
                  <span className="rank-chip">{item.transit_stations} transp.</span>
                  <span className="rank-chip">{item.parks_count} parq.</span>
                  <span className="rank-chip">{item.cultural_events} ev.</span>
                  <span className="rank-chip">{item.venues_active} loc.</span>
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Center Interactive Map */}
        <main className="map-stage">
          <MapView
            geojson={geojson}
            scoredMap={scoredMap}
            activeLayer={activeLayer}
            bounds={meta.bounds}
            selectedBarrioId={selectedBarrioId}
            onSelectBarrio={setSelectedBarrioId}
            year={year}
          />

          {/* Historical Evolution Timeline Bar (preserved, toggled via ENABLE_HISTORY) */}
          {ENABLE_HISTORY && (
            <div className="timeline-bar">
              <div className="timeline-top">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <button
                    className="play-btn"
                    onClick={() => setIsPlaying((p) => !p)}
                    title={isPlaying ? 'Pausar evolución' : 'Reproducir evolución histórica'}
                  >
                    {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                    {isPlaying ? 'Pausar' : 'Evolución'}
                  </button>
                  <span className="year-display">{year}</span>
                </div>

                {cityAvgCurrent && (
                  <div className="city-kpi">
                    Media BCN: <strong>{Math.round(cityAvgCurrent.rent_eur_month)} €/m</strong> ·{' '}
                    <strong>{cityAvgCurrent.no2_ugm3} µg/m³ NO₂</strong> ·{' '}
                    <strong>{cityAvgCurrent.noise_db} dB</strong>
                  </div>
                )}
              </div>

              <input
                type="range"
                min={years[0]}
                max={years[years.length - 1]}
                step="1"
                value={year}
                onChange={(e) => {
                  setIsPlaying(false)
                  setYear(Number(e.target.value))
                }}
              />

              <div className="year-ticks">
                {years.map((y) => (
                  <button
                    key={y}
                    className={`year-tick ${y === year ? 'active' : ''}`}
                    onClick={() => {
                      setIsPlaying(false)
                      setYear(y)
                    }}
                  >
                    {y}
                  </button>
                ))}
              </div>
            </div>
          )}
        </main>

        {/* Right Detail Drawer */}
        {selectedBarrioRec && (
          <BarrioDrawer
            barrioRec={selectedBarrioRec}
            year={year}
            onClose={() => setSelectedBarrioId(null)}
          />
        )}
      </div>
    </div>
  )
}
