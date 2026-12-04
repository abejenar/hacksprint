// Feature flag: historical data (2018–2024) remains stored in SQLite,
// set to true anytime to re-enable the timeline slider and historical trend charts.
export const ENABLE_HISTORY = false

export const LAYERS = {
  score: {
    id: 'score',
    label: 'Recomendación',
    unit: '/100',
    description: 'Puntuación global según tus prioridades',
    higherIsBetter: true,
    gradient: 'linear-gradient(90deg, #ef4444, #f59e0b, #eab308, #22c55e)',
    stops: ['#ef4444', '#f59e0b', '#eab308', '#84cc16', '#22c55e'],
    format: (v) => (v != null ? `${v.toFixed(1)} / 100` : '—'),
  },
  rent_eur_month: {
    id: 'rent_eur_month',
    label: 'Alquiler',
    unit: '€/mes',
    description: 'Alquiler mensual estimado (Incasòl + Catastro/Renta)',
    higherIsBetter: false,
    gradient: 'linear-gradient(90deg, #22c55e, #eab308, #f97316, #ef4444)',
    stops: ['#22c55e', '#84cc16', '#eab308', '#f97316', '#ef4444'],
    format: (v) => (v != null ? `${Math.round(v).toLocaleString('es-ES')} €/mes` : '—'),
  },
  no2_ugm3: {
    id: 'no2_ugm3',
    label: 'Polución NO₂',
    unit: 'µg/m³',
    description: 'Concentración media de NO₂ en calles del barrio',
    higherIsBetter: false,
    gradient: 'linear-gradient(90deg, #06b6d4, #22c55e, #f59e0b, #dc2626)',
    stops: ['#06b6d4', '#22c55e', '#eab308', '#f97316', '#dc2626'],
    format: (v) => (v != null ? `${v.toFixed(1)} µg/m³` : '—'),
  },
  noise_db: {
    id: 'noise_db',
    label: 'Ruido',
    unit: 'dB(A)',
    description: 'Nivel sonoro medio ponderado (Mapa Estratègic de Soroll)',
    higherIsBetter: false,
    gradient: 'linear-gradient(90deg, #38bdf8, #a855f7, #ec4899, #ef4444)',
    stops: ['#38bdf8', '#818cf8', '#a855f7', '#ec4899', '#ef4444'],
    format: (v) => (v != null ? `${v.toFixed(1)} dB(A)` : '—'),
  },
  incidents_total: {
    id: 'incidents_total',
    label: 'Incidentes GUB',
    unit: 'inc./año',
    description: 'Incidentes anuales gestionados por la Guàrdia Urbana',
    higherIsBetter: false,
    gradient: 'linear-gradient(90deg, #10b981, #eab308, #f97316, #b91c1c)',
    stops: ['#10b981', '#84cc16', '#eab308', '#f97316', '#b91c1c'],
    format: (v) => (v != null ? `${Math.round(v).toLocaleString('es-ES')} inc.` : '—'),
  },
  transit_stations: {
    id: 'transit_stations',
    label: 'Transporte',
    unit: 'accesos',
    description: 'Accesos de Metro, FGC, Tram y Renfe en el barrio',
    higherIsBetter: true,
    gradient: 'linear-gradient(90deg, #1e293b, #0284c7, #38bdf8, #67e8f9)',
    stops: ['#1e293b', '#0369a1', '#0284c7', '#38bdf8', '#67e8f9'],
    format: (v) => (v != null ? `${Math.round(v)} accesos` : '—'),
  },
  park_trees_count: {
    id: 'park_trees_count',
    label: 'Zonas Verdes',
    unit: 'árboles',
    description: 'Arbolado en parques y jardines del barrio (Open Data BCN)',
    higherIsBetter: true,
    gradient: 'linear-gradient(90deg, #1e293b, #15803d, #22c55e, #86efac)',
    stops: ['#1e293b', '#166534', '#16a34a', '#22c55e', '#86efac'],
    format: (v) => (v != null ? `${Math.round(v).toLocaleString('es-ES')} árb.` : '—'),
  },
  cultural_events: {
    id: 'cultural_events',
    label: 'Agenda Cultural',
    unit: 'eventos',
    description: 'Eventos culturales registrados en Barcelona (Generalitat)',
    higherIsBetter: true,
    gradient: 'linear-gradient(90deg, #1e293b, #7c3aed, #c084fc, #f472b6)',
    stops: ['#1e293b', '#6d28d9', '#9333ea', '#c084fc', '#f472b6'],
    format: (v) => (v != null ? `${Math.round(v).toLocaleString('es-ES')} ev.` : '—'),
  },
  venues_active: {
    id: 'venues_active',
    label: 'Locales',
    unit: 'locales',
    description: 'Locales comerciales y restauración activos en planta baja (2024)',
    higherIsBetter: true,
    gradient: 'linear-gradient(90deg, #1e293b, #d97706, #f59e0b, #fde047)',
    stops: ['#1e293b', '#b45309', '#d97706', '#f59e0b', '#fde047'],
    format: (v) => (v != null ? `${Math.round(v).toLocaleString('es-ES')} loc.` : '—'),
  },
  avg_age: {
    id: 'avg_age',
    label: 'Edad Media',
    unit: 'años',
    description: 'Edad media de los residentes (Padró Municipal 2026)',
    higherIsBetter: false,
    gradient: 'linear-gradient(90deg, #06b6d4, #22c55e, #eab308, #f97316, #a855f7)',
    stops: ['#06b6d4', '#22c55e', '#eab308', '#f97316', '#a855f7'],
    format: (v) => (v != null ? `${v.toFixed(1)} años` : '—'),
  },
  huts_count: {
    id: 'huts_count',
    label: 'Pisos Turísticos',
    unit: 'HUTs',
    description: 'Viviendas de uso turístico con licencia en el barrio',
    higherIsBetter: false,
    gradient: 'linear-gradient(90deg, #1e293b, #6366f1, #ec4899, #f43f5e)',
    stops: ['#334155', '#6366f1', '#a855f7', '#ec4899', '#f43f5e'],
    format: (v) => (v != null ? `${Math.round(v).toLocaleString('es-ES')} HUTs` : '—'),
  },
}

export const PRESETS = [
  {
    id: 'balanced',
    label: '⚖️ Equilibrado',
    weights: { price: 25, pollution: 15, noise: 15, safety: 15, transit: 10, green: 10, culture: 5, venues: 5 },
  },
  {
    id: 'budget',
    label: '💰 Ahorro + Metro',
    weights: { price: 45, pollution: 10, noise: 10, safety: 10, transit: 20, green: 5, culture: 0, venues: 0 },
  },
  {
    id: 'eco',
    label: '🌿 Verde y calma',
    weights: { price: 10, pollution: 30, noise: 25, safety: 10, transit: 5, green: 20, culture: 0, venues: 0 },
  },
  {
    id: 'urban',
    label: '🎭 Vida y cultura',
    weights: { price: 10, pollution: 5, noise: 0, safety: 10, transit: 20, green: 5, culture: 25, venues: 25 },
  },
]

function hexToRgb(hex) {
  const clean = hex.replace('#', '')
  const num = parseInt(clean, 16)
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

export function interpolateColor(t, stops) {
  const clamped = Math.max(0, Math.min(1, t))
  const scaled = clamped * (stops.length - 1)
  const idx = Math.min(Math.floor(scaled), stops.length - 2)
  const frac = scaled - idx
  const [r1, g1, b1] = hexToRgb(stops[idx])
  const [r2, g2, b2] = hexToRgb(stops[idx + 1])
  const r = Math.round(r1 + (r2 - r1) * frac)
  const g = Math.round(g1 + (g2 - g1) * frac)
  const b = Math.round(b1 + (b2 - b1) * frac)
  return `rgb(${r}, ${g}, ${b})`
}

export function getLayerBounds(layerId, bounds) {
  if (!bounds) return [0, 100]
  switch (layerId) {
    case 'score':
      return [25, 80]
    case 'rent_eur_month':
      return [bounds.rent_min, bounds.rent_max]
    case 'no2_ugm3':
      return [bounds.no2_min, bounds.no2_max]
    case 'noise_db':
      return [bounds.noise_min, bounds.noise_max]
    case 'incidents_total':
      return [bounds.inc_min, Math.min(bounds.inc_max, 18000)]
    case 'transit_stations':
      return [0, Math.min(bounds.transit_max || 25, 22)]
    case 'park_trees_count':
      return [0, Math.min(bounds.trees_max || 3000, 1800)]
    case 'cultural_events':
      return [0, Math.min(bounds.cultural_max || 500, 450)]
    case 'venues_active':
      return [0, Math.min(bounds.venues_max || 2500, 2200)]
    case 'avg_age':
      return [bounds.age_min || 36, bounds.age_max || 50]
    case 'huts_count':
      return [0, Math.min(bounds.huts_max || 1000, 1200)]
    default:
      return [0, 100]
  }
}

export function normInverse(val, vmin, vmax) {
  if (val == null || vmax <= vmin) return 50
  const ratio = (val - vmin) / (vmax - vmin)
  return Math.round(Math.max(0, Math.min(100, (1 - ratio) * 100)) * 10) / 10
}

export function normDirect(val, vmin, vmax) {
  if (val == null || vmax <= vmin) return 50
  const ratio = (val - vmin) / (vmax - vmin)
  return Math.round(Math.max(0, Math.min(100, ratio * 100)) * 10) / 10
}

export function computeScoredBarrios(yearMetricsMap, bounds, weights, maxRent, districte) {
  if (!yearMetricsMap || !bounds) return []
  const wKeys = ['price', 'pollution', 'noise', 'safety', 'transit', 'green', 'culture', 'venues']
  const totalW = wKeys.reduce((acc, k) => acc + (weights[k] || 0), 0)
  const w = {}
  for (const k of wKeys) {
    w[k] = totalW > 0 ? (weights[k] || 0) / totalW : 1 / wKeys.length
  }

  const list = Object.values(yearMetricsMap).map((rec) => {
    const score_price = normInverse(rec.rent_eur_month, bounds.rent_min, bounds.rent_max)
    const score_pollution = normInverse(rec.no2_ugm3, bounds.no2_min, bounds.no2_max)
    const score_noise = normInverse(rec.noise_db, bounds.noise_min, bounds.noise_max)
    const score_safety = normInverse(rec.incidents_total, bounds.inc_min, bounds.inc_max)
    const score_transit = normDirect(rec.transit_stations || 0, 0, Math.min(bounds.transit_max || 25, 22))
    const score_green = normDirect(rec.park_trees_count || 0, 0, Math.min(bounds.trees_max || 3000, 1800))
    const score_culture = normDirect(rec.cultural_events || 0, 0, Math.min(bounds.cultural_max || 500, 450))
    const score_venues = normDirect(rec.venues_active || 0, 0, Math.min(bounds.venues_max || 2500, 2200))

    const score =
      Math.round(
        (w.price * score_price +
          w.pollution * score_pollution +
          w.noise * score_noise +
          w.safety * score_safety +
          w.transit * score_transit +
          w.green * score_green +
          w.culture * score_culture +
          w.venues * score_venues) *
          10
      ) / 10

    const over_budget = maxRent != null && rec.rent_eur_month > maxRent
    const matches_district = !districte || rec.nom_districte === districte
    const eligible = !over_budget && matches_district

    return {
      ...rec,
      score,
      score_price,
      score_pollution,
      score_noise,
      score_safety,
      score_transit,
      score_green,
      score_culture,
      score_venues,
      over_budget,
      eligible,
    }
  })

  list.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1
    return b.score - a.score
  })

  list.forEach((item, idx) => {
    item.rank = idx + 1
  })
  return list
}

export function scoreBadgeStyle(score) {
  if (score >= 68) return { background: 'rgba(34, 197, 94, 0.18)', color: '#4ade80' }
  if (score >= 48) return { background: 'rgba(234, 179, 8, 0.18)', color: '#facc15' }
  return { background: 'rgba(239, 68, 68, 0.18)', color: '#f87171' }
}

// 100% free MapLibre vector styles (no API key, no credit card)
export const MAP_STYLES = {
  hoodmaps: {
    id: 'hoodmaps',
    label: 'Claro (Hoodmaps)',
    url: 'https://tiles.openfreemap.org/styles/positron',
    isDark: false,
  },
  liberty: {
    id: 'liberty',
    label: 'Detallado 3D',
    url: 'https://tiles.openfreemap.org/styles/liberty',
    isDark: false,
  },
  dark: {
    id: 'dark',
    label: 'Oscuro',
    url: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
    isDark: true,
  },
}

// Hoodmaps-style data-driven vibe tag for each barrio
export function getBarrioVibe(rec) {
  if (!rec) return { tag: '🏘️ Barrio', bg: '#334155', fg: '#f8fafc' }
  if (rec.eligible && rec.rank <= 3) {
    return { tag: `⭐ Top #${rec.rank}`, bg: '#f59e0b', fg: '#0f172a' }
  }
  if ((rec.huts_count || 0) >= 500) {
    return { tag: '🧳 Turístico', bg: '#ec4899', fg: '#ffffff' }
  }
  if ((rec.cultural_events || 0) >= 350) {
    return { tag: '🎭 Cultura', bg: '#8b5cf6', fg: '#ffffff' }
  }
  if ((rec.park_trees_count || 0) >= 1400 || (rec.parks_count || 0) >= 14) {
    return { tag: '🌿 Muy verde', bg: '#16a34a', fg: '#ffffff' }
  }
  if ((rec.venues_active || 0) >= 1400) {
    return { tag: '🍽️ Vida de calle', bg: '#d97706', fg: '#ffffff' }
  }
  if ((rec.transit_stations || 0) >= 14) {
    return { tag: '🚇 Conectado', bg: '#0284c7', fg: '#ffffff' }
  }
  if ((rec.rent_eur_month || 1200) <= 920) {
    return { tag: '💸 Asequible', bg: '#10b981', fg: '#052e16' }
  }
  if ((rec.rent_eur_month || 0) >= 1500) {
    return { tag: '💎 Premium', bg: '#4f46e5', fg: '#ffffff' }
  }
  if ((rec.noise_db || 60) <= 53 && (rec.no2_ugm3 || 30) <= 24) {
    return { tag: '🤫 Calma', bg: '#0d9488', fg: '#ffffff' }
  }
  return { tag: '🏘️ Residencial', bg: '#475569', fg: '#f8fafc' }
}
