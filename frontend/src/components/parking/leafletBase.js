// Shared Leaflet setup for every map in the app.
// Tiles: free OpenStreetMap by default. If VITE_MAPBOX_TOKEN is set, Mapbox tiles are used instead
// (and switch between a light and a dark style with the site theme).
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || ''
export const DEFAULT_VIEW = { center: [22.5, 79], zoom: 5 } // all of India, used before anything is known

export function makeTileLayer(theme) {
  if (MAPBOX_TOKEN) {
    const style = theme === 'dark' ? 'dark-v11' : 'streets-v12'
    return L.tileLayer(`https://api.mapbox.com/styles/v1/mapbox/${style}/tiles/512/{z}/{x}/{y}@2x?access_token=${MAPBOX_TOKEN}`, {
      tileSize: 512,
      zoomOffset: -1,
      maxZoom: 19,
      attribution: '© <a href="https://www.mapbox.com/about/maps/">Mapbox</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    })
  }
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    // The dark look for OSM tiles is a CSS filter, see .dark .leaflet-tile-pane in index.css.
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  })
}

// A price pin. Built from plain HTML so it follows the site theme through CSS (see .ps-pin in index.css).
export function priceIcon(label, selected) {
  return L.divIcon({
    className: 'ps-pin-wrap',
    html: `<span class="ps-pin${selected ? ' ps-pin-selected' : ''}">${label}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  })
}

export const dotIcon = (kind) =>
  L.divIcon({ className: 'ps-pin-wrap', html: `<span class="ps-dot ps-dot-${kind}"></span>`, iconSize: [0, 0], iconAnchor: [0, 0] })

export const directionsUrl = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`

export { L }
