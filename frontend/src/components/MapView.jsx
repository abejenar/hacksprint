import React, { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { Box, Layers, Tag } from 'lucide-react'
import {
  LAYERS,
  MAP_STYLES,
  getBarrioVibe,
  getLayerBounds,
  interpolateColor,
} from '../utils/scales'

maplibregl.setWorkerUrl(maplibreWorkerUrl)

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
  const hoveredIdRef = useRef(null)
  const onSelectRef = useRef(onSelectBarrio)
  onSelectRef.current = onSelectBarrio

  const [styleId, setStyleId] = useState('hoodmaps')
  const [is3D, setIs3D] = useState(false)
  const [showTags, setShowTags] = useState(true)
  const [styleReadyVersion, setStyleReadyVersion] = useState(0)
  const [hoverInfo, setHoverInfo] = useState(null)

  const layerConfig = LAYERS[activeLayer] || LAYERS.score
  const [vmin, vmax] = getLayerBounds(activeLayer, bounds)
  const isDarkBasemap = MAP_STYLES[styleId]?.isDark

  // Build enriched GeoJSON for polygons + centroid point labels
  const { enrichedGeojson, labelGeojson } = useMemo(() => {
    if (!geojson || !scoredMap) return { enrichedGeojson: null, labelGeojson: null }

    const features = geojson.features.map((feat) => {
      const cb = feat.properties.codi_barri
      const rec = scoredMap[cb]
      const rawVal = rec ? rec[activeLayer] : null
      const t = rawVal != null && vmax > vmin ? (rawVal - vmin) / (vmax - vmin) : 0.5
      const eligible = rec ? rec.eligible : true
      const fillColor = eligible
        ? interpolateColor(t, layerConfig.stops)
        : isDarkBasemap
        ? '#1e293b'
        : '#cbd5e1'

      const isSelected = selectedBarrioId === cb
      const isTop3 = activeLayer === 'score' && eligible && rec?.rank <= 3
      const vibe = getBarrioVibe(rec)

      return {
        ...feat,
        id: cb,
        properties: {
          ...feat.properties,
          fillColor,
          fillOpacity: eligible ? (isSelected ? 0.72 : isDarkBasemap ? 0.62 : 0.52) : 0.22,
          borderColor: isSelected
            ? '#0284c7'
            : isTop3
            ? '#f59e0b'
            : isDarkBasemap
            ? '#0f172a'
            : '#ffffff',
          borderWidth: isSelected ? 3.5 : isTop3 ? 2.5 : 1.4,
          vibeTag: vibe.tag,
          rank: rec?.rank ?? 99,
          score: rec?.score ?? 0,
        },
      }
    })

    const labelFeatures = features.map((f) => ({
      type: 'Feature',
      id: f.id,
      properties: {
        codi_barri: f.properties.codi_barri,
        label: `${f.properties.nom_barri}\n${f.properties.vibeTag}`,
        shortLabel: f.properties.nom_barri,
        rank: f.properties.rank,
      },
      geometry: {
        type: 'Point',
        coordinates: [f.properties.centroid_lng, f.properties.centroid_lat],
      },
    }))

    return {
      enrichedGeojson: { type: 'FeatureCollection', features },
      labelGeojson: { type: 'FeatureCollection', features: labelFeatures },
    }
  }, [geojson, scoredMap, activeLayer, vmin, vmax, layerConfig, selectedBarrioId, isDarkBasemap])

  // Keep latest data accessible to style.load callback
  const latestDataRef = useRef({ enrichedGeojson, labelGeojson, showTags, isDarkBasemap })
  latestDataRef.current = { enrichedGeojson, labelGeojson, showTags, isDarkBasemap }

  // Helper to mount sources & layers cleanly onto current map style
  const attachDataLayers = (map) => {
    const { enrichedGeojson: polyData, labelGeojson: ptData, showTags: tagsOn, isDarkBasemap: dark } =
      latestDataRef.current
    if (!polyData || !ptData) return

    // Insert polygon fill BELOW basemap text/symbol labels so street names stay crisp on top (Hoodmaps style!)
    const layers = map.getStyle()?.layers || []
    let firstSymbolId
    for (const l of layers) {
      if (l.type === 'symbol') {
        firstSymbolId = l.id
        break
      }
    }

    if (!map.getSource('barrios')) {
      map.addSource('barrios', { type: 'geojson', data: polyData })
    } else {
      map.getSource('barrios').setData(polyData)
    }

    if (!map.getSource('barrios-labels')) {
      map.addSource('barrios-labels', { type: 'geojson', data: ptData })
    } else {
      map.getSource('barrios-labels').setData(ptData)
    }

    if (!map.getLayer('barrios-fill')) {
      map.addLayer(
        {
          id: 'barrios-fill',
          type: 'fill',
          source: 'barrios',
          paint: {
            'fill-color': ['get', 'fillColor'],
            'fill-opacity': [
              'case',
              ['boolean', ['feature-state', 'hover'], false],
              0.78,
              ['get', 'fillOpacity'],
            ],
          },
        },
        firstSymbolId
      )
    }

    if (!map.getLayer('barrios-line')) {
      map.addLayer(
        {
          id: 'barrios-line',
          type: 'line',
          source: 'barrios',
          paint: {
            'line-color': [
              'case',
              ['boolean', ['feature-state', 'hover'], false],
              dark ? '#ffffff' : '#0f172a',
              ['get', 'borderColor'],
            ],
            'line-width': [
              'case',
              ['boolean', ['feature-state', 'hover'], false],
              3,
              ['get', 'borderWidth'],
            ],
          },
        },
        firstSymbolId
      )
    }

    if (!map.getLayer('barrios-vibe-labels')) {
      map.addLayer({
        id: 'barrios-vibe-labels',
        type: 'symbol',
        source: 'barrios-labels',
        layout: {
          visibility: tagsOn ? 'visible' : 'none',
          'text-field': ['get', 'label'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 13, 12, 15, 13.5],
          'text-font': ['Noto Sans Bold'],
          'text-anchor': 'center',
          'text-justify': 'center',
          'text-padding': 4,
          'text-allow-overlap': false,
          'symbol-sort-key': ['get', 'rank'],
        },
        paint: {
          'text-color': dark ? '#f8fafc' : '#0f172a',
          'text-halo-color': dark ? 'rgba(15,23,42,0.92)' : 'rgba(255,255,255,0.94)',
          'text-halo-width': 2.2,
          'text-halo-blur': 0.5,
        },
      })
    }
  }

  // Initialize MapLibre GL map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLES.hoodmaps.url,
      center: [2.154, 41.392],
      zoom: 12.1,
      minZoom: 10.8,
      maxZoom: 16.5,
      pitch: 0,
      bearing: 0,
      attributionControl: true,
    })

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-left')

    map.on('style.load', () => {
      attachDataLayers(map)
      setStyleReadyVersion((v) => v + 1)
    })

    map.on('mousemove', 'barrios-fill', (e) => {
      if (!e.features || !e.features.length) return
      map.getCanvas().style.cursor = 'pointer'
      const feat = e.features[0]
      const cb = feat.properties.codi_barri

      if (hoveredIdRef.current !== null && hoveredIdRef.current !== cb) {
        map.setFeatureState({ source: 'barrios', id: hoveredIdRef.current }, { hover: false })
      }
      hoveredIdRef.current = cb
      map.setFeatureState({ source: 'barrios', id: cb }, { hover: true })

      setHoverInfo({
        codi_barri: cb,
        x: e.point.x,
        y: e.point.y,
      })
    })

    map.on('mouseleave', 'barrios-fill', () => {
      map.getCanvas().style.cursor = ''
      if (hoveredIdRef.current !== null) {
        map.setFeatureState({ source: 'barrios', id: hoveredIdRef.current }, { hover: false })
        hoveredIdRef.current = null
      }
      setHoverInfo(null)
    })

    map.on('click', 'barrios-fill', (e) => {
      if (!e.features || !e.features.length) return
      const cb = e.features[0].properties.codi_barri
      onSelectRef.current(cb)
    })

    mapRef.current = map

    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Update GeoJSON data whenever layer, weights, selection, or style finishes loading
  useEffect(() => {
    const map = mapRef.current
    if (!map || !enrichedGeojson || !labelGeojson) return
    if (!map.isStyleLoaded()) return

    if (!map.getSource('barrios')) {
      attachDataLayers(map)
    } else {
      map.getSource('barrios').setData(enrichedGeojson)
      map.getSource('barrios-labels').setData(labelGeojson)
    }
  }, [enrichedGeojson, labelGeojson, styleReadyVersion])

  // Toggle Hoodmaps vibe labels visibility
  useEffect(() => {
    const map = mapRef.current
    if (!map || !map.isStyleLoaded()) return
    if (map.getLayer('barrios-vibe-labels')) {
      map.setLayoutProperty('barrios-vibe-labels', 'visibility', showTags ? 'visible' : 'none')
    }
  }, [showTags, styleReadyVersion])

  // Switch basemap style cleanly
  const handleStyleChange = (nextStyleId) => {
    if (nextStyleId === styleId) return
    setStyleId(nextStyleId)
    const map = mapRef.current
    if (map) {
      map.setStyle(MAP_STYLES[nextStyleId].url)
    }
  }

  // Toggle 3D pitch view
  const handleToggle3D = () => {
    const next = !is3D
    setIs3D(next)
    const map = mapRef.current
    if (!map) return
    if (next && styleId === 'hoodmaps') {
      handleStyleChange('liberty')
    }
    map.easeTo({
      pitch: next ? 48 : 0,
      bearing: next ? -15 : 0,
      duration: 600,
    })
  }

  // Smooth flyTo selected barrio
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedBarrioId || !geojson) return
    const feat = geojson.features.find((f) => f.properties.codi_barri === selectedBarrioId)
    if (feat) {
      map.flyTo({
        center: [feat.properties.centroid_lng, feat.properties.centroid_lat],
        zoom: Math.max(map.getZoom(), 13.4),
        duration: 650,
      })
    }
  }, [selectedBarrioId, geojson])

  const hoveredRec = hoverInfo && scoredMap ? scoredMap[hoverInfo.codi_barri] : null
  const hoveredVibe = hoveredRec ? getBarrioVibe(hoveredRec) : null

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      {/* Top-left Hoodmaps Style & 3D Controls */}
      <div className="map-toolbar">
        <div className="map-toolbar-group">
          <Layers size={13} style={{ color: '#94a3b8', marginLeft: 4 }} />
          {Object.values(MAP_STYLES).map((st) => (
            <button
              key={st.id}
              className={`map-ctrl-btn ${styleId === st.id ? 'active' : ''}`}
              onClick={() => handleStyleChange(st.id)}
            >
              {st.label}
            </button>
          ))}
        </div>

        <button
          className={`map-ctrl-btn standalone ${showTags ? 'active' : ''}`}
          onClick={() => setShowTags((t) => !t)}
          title="Mostrar u ocultar etiquetas estilo Hoodmaps"
        >
          <Tag size={13} />
          Tags
        </button>

        <button
          className={`map-ctrl-btn standalone ${is3D ? 'active' : ''}`}
          onClick={handleToggle3D}
          title="Inclinar mapa en 3D"
        >
          <Box size={13} />
          {is3D ? '3D' : '2D'}
        </button>
      </div>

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

      {/* Sleek Hoodmaps Hover Card */}
      {hoveredRec && hoverInfo && (
        <div
          className="hood-hover-card"
          style={{
            left: Math.min(hoverInfo.x + 16, window.innerWidth - 620),
            top: Math.max(16, hoverInfo.y - 16),
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <strong style={{ fontSize: 13.5 }}>{hoveredRec.nom_barri}</strong>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                padding: '2px 7px',
                borderRadius: 999,
                background: hoveredVibe.bg,
                color: hoveredVibe.fg,
                whiteSpace: 'nowrap',
              }}
            >
              {hoveredVibe.tag}
            </span>
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>
            {hoveredRec.nom_districte}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 3 }}>
            <span style={{ color: '#cbd5e1' }}>{layerConfig.label}:</span>
            <strong style={{ color: '#38bdf8' }}>{layerConfig.format(hoveredRec[activeLayer])}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
            <span style={{ color: '#94a3b8' }}>Score global:</span>
            <strong style={{ color: '#4ade80' }}>
              {hoveredRec.score.toFixed(1)}/100 (#{hoveredRec.rank})
            </strong>
          </div>
          {hoveredRec.over_budget && (
            <div style={{ color: '#f87171', fontSize: 11, marginTop: 4, fontWeight: 600 }}>
              Fuera de presupuesto máx.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
