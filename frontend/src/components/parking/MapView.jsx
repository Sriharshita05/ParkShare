import { useEffect, useRef } from 'react'
import { L, makeTileLayer, priceIcon, dotIcon, DEFAULT_VIEW, MAPBOX_TOKEN } from './leafletBase'
import useTheme from '../../hooks/useTheme'
import { rupees } from '../../utils/format'

// Interactive map of parking spaces (Leaflet; OpenStreetMap or Mapbox tiles).
//   spaces      list of spaces; those without a `location` are skipped
//   selectedId  highlighted space; onSelect(id) is called when a pin is clicked
//   center      { lat, lng } of the search point (shown as a blue dot) or null
//   radiusKm    draws a circle around `center`
//   interactive false for a small, fixed map (the space page)
export default function MapView({ spaces = [], selectedId, onSelect, center = null, radiusKm = 0, interactive = true, className = '' }) {
  const box = useRef(null)
  const map = useRef(null)
  const tiles = useRef(null)
  const layer = useRef(null)
  const markers = useRef(new Map())
  const fitted = useRef('')
  const theme = useTheme()
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect

  // Create the map once.
  useEffect(() => {
    const m = L.map(box.current, {
      zoomControl: interactive,
      dragging: interactive,
      scrollWheelZoom: false, // keeps page scrolling usable; zoom with the +/- buttons or pinch
      doubleClickZoom: interactive,
      touchZoom: interactive,
      boxZoom: false,
      keyboard: interactive,
    }).setView(DEFAULT_VIEW.center, DEFAULT_VIEW.zoom)
    layer.current = L.layerGroup().addTo(m)
    map.current = m
    const resize = new ResizeObserver(() => m.invalidateSize())
    resize.observe(box.current)
    return () => {
      resize.disconnect()
      m.remove()
      map.current = null
      tiles.current = null
      markers.current.clear()
      fitted.current = ''
    }
  }, [interactive])

  // Tiles follow the theme.
  useEffect(() => {
    if (!map.current) return
    tiles.current?.remove()
    tiles.current = makeTileLayer(theme).addTo(map.current)
    tiles.current.bringToBack()
  }, [theme, interactive])

  // Pins, search point, radius circle.
  useEffect(() => {
    const m = map.current
    if (!m) return
    layer.current.clearLayers()
    markers.current.clear()
    const points = []
    if (center) {
      L.marker([center.lat, center.lng], { icon: dotIcon('me'), interactive: false, keyboard: false }).addTo(layer.current)
      points.push([center.lat, center.lng])
      if (radiusKm > 0) {
        L.circle([center.lat, center.lng], { radius: radiusKm * 1000, weight: 1.5, dashArray: '6 6', color: '#16a34a', fillColor: '#16a34a', fillOpacity: 0.05, interactive: false }).addTo(layer.current)
      }
    }
    for (const s of spaces) {
      if (!s.location) continue
      const marker = L.marker([s.location.lat, s.location.lng], {
        icon: priceIcon(rupees(s.pricePerHour), s.id === selectedId),
        keyboard: true,
        title: `${s.title} - ${rupees(s.pricePerHour)}/hr`,
        zIndexOffset: s.id === selectedId ? 1000 : 0,
      }).addTo(layer.current)
      marker.on('click', () => onSelectRef.current?.(s.id))
      markers.current.set(s.id, marker)
      points.push([s.location.lat, s.location.lng])
    }

    // Re-frame only when the set of results (or the search point) changes, not when a pin is selected.
    const signature = `${center ? `${center.lat},${center.lng}` : ''}|${radiusKm}|${spaces.map((s) => s.id).join(',')}`
    if (signature !== fitted.current && points.length) {
      fitted.current = signature
      if (points.length === 1) m.setView(points[0], 16)
      else {
        const bounds = L.latLngBounds(points)
        if (center && radiusKm > 0) bounds.extend(L.latLng(center.lat, center.lng).toBounds(radiusKm * 2000))
        m.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 })
      }
    }
    // selectedId is handled by the next effect so a click does not rebuild every pin
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaces, center, radiusKm, interactive])

  // Highlight the selected pin and bring it into view.
  useEffect(() => {
    markers.current.forEach((marker, id) => {
      const s = spaces.find((x) => x.id === id)
      if (!s) return
      marker.setIcon(priceIcon(rupees(s.pricePerHour), id === selectedId))
      marker.setZIndexOffset(id === selectedId ? 1000 : 0)
    })
    const m = map.current
    const sel = markers.current.get(selectedId)
    if (m && sel && interactive && !m.getBounds().pad(-0.1).contains(sel.getLatLng())) m.panTo(sel.getLatLng())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])

  return (
    <div className={`relative z-0 overflow-hidden rounded-2xl border border-navy-100 shadow-soft ${className}`}>
      <div ref={box} className={`h-full w-full ${MAPBOX_TOKEN ? 'ps-mapbox' : ''}`} role="application" aria-label="Map of parking spaces" />
    </div>
  )
}
