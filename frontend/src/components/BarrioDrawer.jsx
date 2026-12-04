import React, { useEffect, useState } from 'react'
import {
  X,
  Home,
  Wind,
  Volume2,
  Shield,
  TrainFront,
  Trees,
  Sparkles,
  Store,
  Calendar,
  MapPin,
  Ticket,
  ExternalLink,
  Users,
} from 'lucide-react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts'
import { ENABLE_HISTORY, scoreBadgeStyle } from '../utils/scales'

function MiniTrendChart({ title, subtitle, data, dataKey, cityKey, color, unit, currentYear }) {
  return (
    <div className="chart-card">
      <div className="chart-title">
        <span>{title}</span>
        <span className="chart-sub">{subtitle}</span>
      </div>
      <div style={{ width: '100%', height: 135 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 12, left: -12, bottom: 2 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
            <XAxis
              dataKey="year"
              tick={{ fill: '#94a3b8', fontSize: 10 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: '#94a3b8', fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              width={44}
            />
            <Tooltip
              contentStyle={{
                background: '#0f172a',
                border: '1px solid rgba(56,189,248,0.35)',
                borderRadius: 8,
                fontSize: 11,
                color: '#f1f5f9',
              }}
              formatter={(value, name) => [
                `${typeof value === 'number' ? value.toLocaleString('es-ES') : value} ${unit}`,
                name === dataKey ? 'Barrio' : 'Media BCN',
              ]}
            />
            <ReferenceLine x={currentYear} stroke="#38bdf8" strokeDasharray="3 3" />
            <Line
              type="monotone"
              dataKey={cityKey}
              stroke="#64748b"
              strokeWidth={1.6}
              strokeDasharray="4 4"
              dot={false}
              name={cityKey}
            />
            <Line
              type="monotone"
              dataKey={dataKey}
              stroke={color}
              strokeWidth={2.5}
              dot={{ r: 3, fill: color }}
              activeDot={{ r: 5 }}
              name={dataKey}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export default function BarrioDrawer({ barrioRec, year, onClose }) {
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(false)
  const [events, setEvents] = useState([])
  const [loadingEvents, setLoadingEvents] = useState(false)

  useEffect(() => {
    if (!barrioRec) return
    let cancelled = false
    setLoadingEvents(true)
    fetch(`/api/barrios/${barrioRec.codi_barri}/events?limit=10`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) {
          setEvents(d.events || [])
          setLoadingEvents(false)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEvents([])
          setLoadingEvents(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [barrioRec?.codi_barri])

  useEffect(() => {
    if (!barrioRec || !ENABLE_HISTORY) return
    let cancelled = false
    setLoading(true)
    fetch(`/api/barrios/${barrioRec.codi_barri}/history`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) {
          setHistory(d.history || [])
          setLoading(false)
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [barrioRec?.codi_barri])

  if (!barrioRec) return null

  const subscores = [
    { label: 'Precio asequible', val: barrioRec.score_price, color: '#22c55e', icon: Home },
    { label: 'Calidad del aire', val: barrioRec.score_pollution, color: '#06b6d4', icon: Wind },
    { label: 'Tranquilidad / Ruido', val: barrioRec.score_noise, color: '#a855f7', icon: Volume2 },
    { label: 'Seguridad / GUB', val: barrioRec.score_safety, color: '#f59e0b', icon: Shield },
    { label: 'Transporte público', val: barrioRec.score_transit, color: '#38bdf8', icon: TrainFront },
    { label: 'Zonas verdes', val: barrioRec.score_green, color: '#4ade80', icon: Trees },
    { label: 'Agenda cultural', val: barrioRec.score_culture, color: '#c084fc', icon: Sparkles },
    { label: 'Comercio y locales', val: barrioRec.score_venues, color: '#fbbf24', icon: Store },
  ]

  const topEvents = barrioRec.top_event_types || []

  return (
    <aside className="drawer">
      <div className="drawer-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
            <span className="score-pill" style={scoreBadgeStyle(barrioRec.score)}>
              #{barrioRec.rank} · {barrioRec.score.toFixed(1)}/100
            </span>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>Datos actuales</span>
          </div>
          <h2 style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' }}>
            {barrioRec.nom_barri}
          </h2>
          <div style={{ fontSize: 12, color: '#94a3b8' }}>
            Distrito: {barrioRec.nom_districte}
          </div>
        </div>
        <button className="close-btn" onClick={onClose} title="Cerrar panel">
          <X size={16} />
        </button>
      </div>

      <div className="drawer-body">
        {/* Core + New Dimensions KPI Grid */}
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">Alquiler est.</div>
            <div className="kpi-value">
              {Math.round(barrioRec.rent_eur_month).toLocaleString('es-ES')} €/m
            </div>
            <div className="kpi-delta" style={{ color: '#94a3b8' }}>
              Renta: {Math.round(barrioRec.income_eur || 0).toLocaleString('es-ES')} €/p
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">Polución NO₂</div>
            <div className="kpi-value">{barrioRec.no2_ugm3.toFixed(1)} µg/m³</div>
            <div className="kpi-delta" style={{ color: '#94a3b8' }}>
              Ruido: {barrioRec.noise_db.toFixed(1)} dB(A)
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">Transporte público</div>
            <div className="kpi-value">{barrioRec.transit_stations} accesos</div>
            <div className="kpi-delta" style={{ color: '#94a3b8' }}>
              Metro, FGC, Tram, Renfe
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">Zonas verdes</div>
            <div className="kpi-value">{barrioRec.parks_count} parques</div>
            <div className="kpi-delta" style={{ color: '#4ade80' }}>
              {(barrioRec.park_trees_count || 0).toLocaleString('es-ES')} árboles en parque
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">Locales planta baja</div>
            <div className="kpi-value">
              {(barrioRec.venues_active || 0).toLocaleString('es-ES')} activos
            </div>
            <div className="kpi-delta" style={{ color: '#94a3b8' }}>
              {barrioRec.venues_food_drink || 0} rest./bares · {barrioRec.venues_nightlife || 0} ocio noc.
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">Incidentes GUB</div>
            <div className="kpi-value">
              {barrioRec.incidents_total.toLocaleString('es-ES')}
            </div>
            <div className="kpi-delta" style={{ color: '#94a3b8' }}>
              {barrioRec.huts_count.toLocaleString('es-ES')} pisos turísticos
            </div>
          </div>
        </div>

        {/* Demographic Profile Card (Padró 2026) */}
        <div className="kpi-card" style={{ padding: '12px 14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Users size={14} color="#38bdf8" />
              Perfil demográfico (Padró 2026)
            </span>
            <strong style={{ color: '#38bdf8', fontSize: 13 }}>
              {(barrioRec.avg_age || 0).toFixed(1)} años
            </strong>
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 8 }}>
            Población total:{' '}
            <strong style={{ color: '#f1f5f9' }}>
              {(barrioRec.population || 0).toLocaleString('es-ES')} hab.
            </strong>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
            <div style={{ background: 'rgba(15,23,42,0.65)', padding: '6px 8px', borderRadius: 8, textAlign: 'center' }}>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>&lt; 15 años</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#4ade80' }}>
                {(barrioRec.pct_under_15 || 0).toFixed(1)}%
              </div>
            </div>
            <div style={{ background: 'rgba(15,23,42,0.65)', padding: '6px 8px', borderRadius: 8, textAlign: 'center' }}>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>20–34 años</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#38bdf8' }}>
                {(barrioRec.pct_young_20_34 || 0).toFixed(1)}%
              </div>
            </div>
            <div style={{ background: 'rgba(15,23,42,0.65)', padding: '6px 8px', borderRadius: 8, textAlign: 'center' }}>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>≥ 65 años</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#c084fc' }}>
                {(barrioRec.pct_senior_65_plus || 0).toFixed(1)}%
              </div>
            </div>
          </div>
        </div>

        {/* Cultural Agenda Breakdown + Next 10 Events */}
        <div className="kpi-card" style={{ padding: '12px 14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={14} color="#c084fc" />
              Agenda Cultural en el barrio
            </span>
            <strong style={{ color: '#c084fc', fontSize: 13 }}>
              {(barrioRec.cultural_events || 0).toLocaleString('es-ES')} eventos
            </strong>
          </div>
          {topEvents.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {topEvents.map((ev) => (
                <span
                  key={ev.category}
                  style={{
                    fontSize: 11,
                    padding: '3px 8px',
                    borderRadius: 999,
                    background: 'rgba(192, 132, 252, 0.14)',
                    border: '1px solid rgba(192, 132, 252, 0.3)',
                    color: '#e9d5ff',
                  }}
                >
                  {ev.category} ({ev.count})
                </span>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
              Sin eventos geolocalizados registrados en este barrio.
            </div>
          )}

          {/* Upcoming / Recent Events List */}
          {loadingEvents ? (
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 10 }}>
              Cargando próximos eventos...
            </div>
          ) : events.length > 0 ? (
            <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(148,163,184,0.14)' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Próximos / últimos {events.length} eventos
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 290, overflowY: 'auto', paddingRight: 4 }}>
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      background: 'rgba(15, 23, 42, 0.65)',
                      border: '1px solid rgba(148, 163, 184, 0.14)',
                      borderRadius: 9,
                      padding: '8px 10px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#f1f5f9', lineHeight: 1.3 }}>
                        {ev.title}
                      </div>
                      {ev.url && (
                        <a
                          href={ev.url}
                          target="_blank"
                          rel="noreferrer"
                          title="Abrir enlace del evento"
                          style={{ color: '#38bdf8', flexShrink: 0, marginTop: 1 }}
                        >
                          <ExternalLink size={12} />
                        </a>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 5, fontSize: 10.5, color: '#94a3b8' }}>
                      {ev.start_date && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <Calendar size={11} color="#38bdf8" />
                          {ev.start_date}
                          {ev.end_date && ev.end_date !== ev.start_date ? ` → ${ev.end_date}` : ''}
                        </span>
                      )}
                      {ev.category && (
                        <span style={{ color: '#d8b4fe', fontWeight: 600 }}>{ev.category}</span>
                      )}
                    </div>

                    {ev.venue && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4, fontSize: 10.5, color: '#cbd5e1' }}>
                        <MapPin size={11} color="#94a3b8" style={{ flexShrink: 0 }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {ev.venue}
                        </span>
                      </div>
                    )}

                    {(ev.price || ev.is_free === 1) && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4, fontSize: 10.5 }}>
                        <Ticket size={11} color={ev.is_free ? '#4ade80' : '#fbbf24'} style={{ flexShrink: 0 }} />
                        <span style={{ color: ev.is_free ? '#4ade80' : '#fde68a' }}>
                          {ev.price || 'Gratuït'}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Subscore breakdown */}
        <div>
          <div className="section-title">Desglose de puntuación</div>
          <div className="subscore-list">
            {subscores.map(({ label, val, color, icon: Icon }) => (
              <div key={label} className="subscore-row">
                <div className="subscore-top">
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#cbd5e1' }}>
                    <Icon size={13} color={color} />
                    {label}
                  </span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{val.toFixed(0)}/100</strong>
                </div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${val}%`, background: color }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Historical Evolution Charts (preserved, toggled via ENABLE_HISTORY) */}
        {ENABLE_HISTORY && (
          <div>
            <div className="section-title">
              <span>Evolución histórica (2018–2024)</span>
              <span style={{ fontSize: 10, fontWeight: 500, textTransform: 'none' }}>
                — Barrio · --- Media BCN
              </span>
            </div>

            {loading ? (
              <div style={{ fontSize: 12, color: '#94a3b8', padding: 12 }}>Cargando histórico...</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <MiniTrendChart
                  title="Alquiler mensual estimado"
                  subtitle="€/mes"
                  data={history}
                  dataKey="rent_eur_month"
                  cityKey="city_rent"
                  color="#f97316"
                  unit="€/mes"
                  currentYear={year}
                />
                <MiniTrendChart
                  title="Calidad del aire (NO₂)"
                  subtitle="µg/m³"
                  data={history}
                  dataKey="no2_ugm3"
                  cityKey="city_no2"
                  color="#06b6d4"
                  unit="µg/m³"
                  currentYear={year}
                />
                <MiniTrendChart
                  title="Nivel de ruido ambiental"
                  subtitle="dB(A)"
                  data={history}
                  dataKey="noise_db"
                  cityKey="city_noise"
                  color="#a855f7"
                  unit="dB(A)"
                  currentYear={year}
                />
                <MiniTrendChart
                  title="Incidentes Guàrdia Urbana"
                  subtitle="Total anual"
                  data={history}
                  dataKey="incidents_total"
                  cityKey="city_incidents"
                  color="#ef4444"
                  unit="inc."
                  currentYear={year}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}
