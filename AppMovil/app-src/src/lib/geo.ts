import type { GeoPt } from '../types'
const EARTH_R = 6378137
// Shoelace area on an equirectangular projection local to the polygon's own latitude — accurate
// enough for field-sized parcels (a few km across) without pulling in a geodesy library.
export function areaHa(poly: GeoPt[]) {
  if (poly.length < 3) return 0
  const lat0 = (poly.reduce((a, p) => a + p.lat, 0) / poly.length) * Math.PI / 180
  const toXY = (p: GeoPt) => ({ x: (p.lon * Math.PI / 180) * EARTH_R * Math.cos(lat0), y: (p.lat * Math.PI / 180) * EARTH_R })
  const pts = poly.map(toXY)
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length]
    s += a.x * b.y - b.x * a.y
  }
  return Math.abs(s) / 2 / 10000
}
export function centroid(poly: GeoPt[], fallback: GeoPt): GeoPt {
  if (!poly.length) return fallback
  return { lat: poly.reduce((a, p) => a + p.lat, 0) / poly.length, lon: poly.reduce((a, p) => a + p.lon, 0) / poly.length }
}
export const fmtCoord = (lat: number, lon: number) =>
  `${Math.abs(lat).toFixed(5)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(5)}° ${lon >= 0 ? 'E' : 'O'}`
export function parseCoords(s: string) {
  const m = s.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)$/)
  if (!m) return null
  const lat = +m[1], lon = +m[2]
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null
}
