import React, { useEffect, useRef } from 'react'
import L from 'leaflet'
import { LAYERS, getLayerBounds, interpolateColor } from '../utils/scales'

export default function MapView({
  geojson,
  scoredMap,
  activeLayer,
  bounds,
  selectedBarrioId,
  onSelectBarrio,
  year,
}) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const geoLayerRef = useRef(null)

  const layerConfig = LAYERS[activeLayer] || LAYERS.score
  const [vmin, vmax] = getLayerBounds(activeLayer, bounds)

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [41.392, 2.154],
      zoom: 12,
      minZoom: 11,
      maxZoom: 16,
      zoomControl: false,
      preferCanvas: true,
    })

    L.control.zoom({ position: 'topleft' }).addTo(map)

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO | Datos: Open Data BCN & Generalitat',
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map)

    mapRef.current = map

    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Mount GeoJSON layer once data arrives
  useEffect(() => {
    const map = mapRef.current
    if (!map || !geojson || geoLayerRef.current) return

    const layer = L.geoJSON(geojson, {
      style: () => ({
        fillColor: '#334155',
        fillOpacity: 0.72,
        color: '#0f172a',
        weight: 1.2,
      }),
      onEachFeature: (feature, featureLayer) => {
        const cb = feature.properties.codi_barri
        featureLayer.on({
          mouseover: (e) => {
            const target = e.target
            target.setStyle({ weight: 2.6, color: '#ffffff' })
            target.bringToFront()
          },
          mouseout: (e) => {
            const isSelected = e.target._isSelectedBarrio
            const isTop3 = e.target._isTop3Barrio
            e.target.setStyle({
              weight: isSelected ? 3.2 : isTop3 ? 2.2 : 1.1,
              color: isSelected ? '#38bdf8' : isTop3 ? '#fbbf24' : '#0f172a',
            })
          },
          click: () => {
            onSelectBarrio(cb)
          },
        })
      },
    }).addTo(map)

    geoLayerRef.current = layer
  }, [geojson, onSelectBarrio])

  // Update colors & tooltips smoothly whenever year, layer, weights, or selection change
  useEffect(() => {
    const geoLayer = geoLayerRef.current
    if (!geoLayer || !scoredMap) return

    geoLayer.eachLayer((featureLayer) => {
      const props = featureLayer.feature.properties
      const cb = props.codi_barri
      const rec = scoredMap[cb]
      if (!rec) return

      const rawVal = rec[activeLayer]
      const t = vmax > vmin ? (rawVal - vmin) / (vmax - vmin) : 0.5
      const fillColor = rec.eligible
        ? interpolateColor(t, layerConfig.stops)
        : '#1e293b'

      const isSelected = selectedBarrioId === cb
      const isTop3 = activeLayer === 'score' && rec.eligible && rec.rank <= 3

      featureLayer._isSelectedBarrio = isSelected
      featureLayer._isTop3Barrio = isTop3

      featureLayer.setStyle({
        fillColor,
        fillOpacity: rec.eligible ? (isSelected ? 0.9 : 0.76) : 0.35,
        color: isSelected ? '#38bdf8' : isTop3 ? '#fbbf24' : '#0f172a',
        weight: isSelected ? 3.2 : isTop3 ? 2.2 : 1.1,
      })

      const badge = isTop3 ? ` · ⭐ Top #${rec.rank}` : ''
      const overTag = rec.over_budget
        ? `<div style="color:#f87171;font-size:11px;margin-top:2px;">Fuera de presupuesto</div>`
        : ''

      const html = `
        <div style="min-width:170px">
          <div style="font-weight:800;font-size:13px;margin-bottom:2px;">
            ${props.nom_barri}${badge}
          </div>
          <div style="color:#94a3b8;font-size:11px;margin-bottom:6px;">
            ${props.nom_districte} · ${year}
          </div>
          <div style="display:flex;justify-content:space-between;gap:12px;font-size:12px;">
            <span style="color:#cbd5e1;">${layerConfig.label}:</span>
            <strong style="color:#38bdf8;">${layerConfig.format(rawVal)}</strong>
          </div>
          ${
            activeLayer !== 'score'
              ? `<div style="display:flex;justify-content:space-between;gap:12px;font-size:11.5px;margin-top:2px;">
                   <span style="color:#94a3b8;">Score global:</span>
                   <strong style="color:#4ade80;">${rec.score.toFixed(1)}/100 (#${rec.rank})</strong>
                 </div>`
              : `<div style="display:flex;justify-content:space-between;gap:12px;font-size:11.5px;margin-top:2px;">
                   <span style="color:#94a3b8;">Alquiler est.:</span>
                   <strong>${Math.round(rec.rent_eur_month).toLocaleString('es-ES')} €/mes</strong>
                 </div>`
          }
          ${overTag}
        </div>
      `

      if (featureLayer.getTooltip()) {
        featureLayer.setTooltipContent(html)
      } else {
        featureLayer.bindTooltip(html, {
          sticky: true,
          className: 'bcn-tooltip',
          direction: 'top',
          offset: [0, -8],
        })
      }

      if (isSelected) {
        featureLayer.bringToFront()
      }
    })
  }, [scoredMap, activeLayer, vmin, vmax, layerConfig, selectedBarrioId, year])

  // Pan smoothly to selected barrio
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedBarrioId || !geojson) return
    const feat = geojson.features.find((f) => f.properties.codi_barri === selectedBarrioId)
    if (feat) {
      map.flyTo([feat.properties.centroid_lat, feat.properties.centroid_lng], Math.max(map.getZoom(), 13), {
        duration: 0.45,
      })
    }
  }, [selectedBarrioId, geojson])

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      {/* Floating Legend */}
      <div className="map-legend">
        <div className="legend-title">{layerConfig.label}</div>
        <div className="legend-bar" style={{ background: layerConfig.gradient }} />
        <div className="legend-labels">
          <span>{layerConfig.format(vmin)}</span>
          <span>{layerConfig.format(vmax)}</span>
        </div>
        <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 5, lineHeight: 1.3 }}>
          {layerConfig.description}
        </div>
      </div>
    </div>
  )
}
