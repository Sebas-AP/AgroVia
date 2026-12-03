import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { GeoPt } from '../types'

export const NDVI_STOPS = ['#a4472f', '#d49a1f', '#e6d26b', '#a9c46a', '#5f9a52', '#2d6b3d']
export const ndviColor = (v: number) => NDVI_STOPS[Math.max(0, Math.min(5, Math.floor(v * 6.5)))]

// Plain divIcons, not Leaflet's default image marker — that one breaks under bundlers unless its
// image assets are copied by hand.
const vertexIcon = L.divIcon({
  className: '', iconSize: [14, 14], iconAnchor: [7, 7],
  html: '<span style="display:block;width:14px;height:14px;border-radius:50%;background:#E6B44D;border:2px solid #FFFCF6;box-shadow:0 1px 3px rgba(0,0,0,.4)"></span>',
})
const markerIcon = (selected?: boolean) => L.divIcon({
  className: '', iconSize: [18, 18], iconAnchor: [9, 9],
  html: `<span style="display:block;width:18px;height:18px;border-radius:50%;background:${selected ? '#E6B44D' : '#174C38'};border:2px solid #FFFCF6;box-shadow:0 1px 3px rgba(0,0,0,.4)"></span>`,
})

interface Props {
  center: GeoPt; polygon: GeoPt[]; onChange?: (p: GeoPt[]) => void; drawing?: boolean
  layer?: 'vision' | 'ndvi'; ndvi?: number; className?: string; label?: string
  markers?: { lat: number; lon: number; id: string; selected?: boolean; onClick: () => void; name: string }[]
}
export function SatMap({ center, polygon, onChange, drawing, layer = 'vision', ndvi = 0.6, className = '', label, markers }: Props) {
  const elRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const polygonRef = useRef<L.Polygon | null>(null)
  const otherLayersRef = useRef<L.Layer[]>([])

  useEffect(() => {
    if (!elRef.current) return
    const map = L.map(elRef.current, { zoomControl: false, attributionControl: true }).setView([center.lat, center.lon], 17)
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      attribution: 'Esri, Maxar, Earthstar Geographics', maxZoom: 19,
    }).addTo(map)
    mapRef.current = map
    const ro = new ResizeObserver(() => map.invalidateSize())
    ro.observe(elRef.current)
    return () => { ro.disconnect(); map.remove(); mapRef.current = null }
  }, [])

  // Only snap the view before a polygon exists (e.g. right after geolocation) — once vertices are
  // on screen, don't fight the user's own pan/zoom on every render. With no polygon but markers
  // scattered well beyond a close-up zoom (e.g. distant buyers), fit them all in instead.
  const markersKey = (markers || []).map((m) => `${m.id}:${m.lat.toFixed(4)},${m.lon.toFixed(4)}`).join('|')
  useEffect(() => {
    const map = mapRef.current
    if (!map || polygon.length > 0) return
    if (markers && markers.length > 0) {
      map.fitBounds(L.latLngBounds([[center.lat, center.lon], ...markers.map((m) => [m.lat, m.lon] as [number, number])]), { padding: [30, 30] })
    } else {
      map.setView([center.lat, center.lon], 17)
    }
  }, [center.lat, center.lon, polygon.length, markersKey])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (polygonRef.current) { map.removeLayer(polygonRef.current); polygonRef.current = null }
    otherLayersRef.current.forEach((l) => map.removeLayer(l))
    otherLayersRef.current = []

    if (polygon.length > 1) {
      const latlngs = polygon.map((p) => [p.lat, p.lon] as [number, number])
      const fillColor = layer === 'ndvi' ? ndviColor(ndvi) : '#E6B44D'
      polygonRef.current = L.polygon(latlngs, { color: '#FFFCF6', weight: 2, fillColor, fillOpacity: layer === 'ndvi' ? 0.45 : 0.22 }).addTo(map)
    }
    if (onChange) {
      polygon.forEach((p, i) => {
        const m = L.marker([p.lat, p.lon], { draggable: !drawing, icon: vertexIcon }).addTo(map)
        m.on('drag', () => {
          const poly = polygonRef.current
          if (!poly) return
          const latlngs = (poly.getLatLngs()[0] as L.LatLng[]).slice()
          latlngs[i] = m.getLatLng()
          poly.setLatLngs(latlngs)
        })
        m.on('dragend', () => {
          const ll = m.getLatLng()
          onChange(polygon.map((pt, k) => (k === i ? { lat: ll.lat, lon: ll.lng } : pt)))
        })
        otherLayersRef.current.push(m)
      })
    }
    markers?.forEach((mk) => {
      const m = L.marker([mk.lat, mk.lon], { icon: markerIcon(mk.selected) }).addTo(map)
      m.on('click', mk.onClick)
      otherLayersRef.current.push(m)
    })
  }, [polygon, layer, ndvi, drawing, onChange, markers])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !drawing || !onChange) return
    const onClick = (e: L.LeafletMouseEvent) => onChange([...polygon, { lat: e.latlng.lat, lon: e.latlng.lng }])
    map.on('click', onClick)
    return () => { map.off('click', onClick) }
  }, [drawing, onChange, polygon])

  return (
    <div className={`relative overflow-hidden bg-[#6B8A5C] ${className}`}>
      {/* isolate: Leaflet's internal panes use z-index up to 700, which otherwise escapes this
          container (it has no stacking context of its own) and paints over the label below. */}
      <div ref={elRef} className="relative isolate w-full h-full" />
      {label && <span className="absolute left-3 top-3 rounded-full bg-graphite/80 text-warm text-[12px] font-extrabold tracking-wide px-2.5 py-1.5 pointer-events-none">{label}</span>}
    </div>
  )
}
export function NdviLegend() {
  return (
    <div>
      <div className="flex h-3.5 rounded-full overflow-hidden">{NDVI_STOPS.map((c) => <span key={c} className="flex-1" style={{ background: c }} />)}</div>
      <div className="flex justify-between text-[13px] font-bold mt-1 text-graphite/75"><span>Poca vegetación</span><span>Vigorosa</span></div>
    </div>
  )
}
