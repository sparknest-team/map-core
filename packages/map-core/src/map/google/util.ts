import LngLat from './LngLat'
import Pixel from './Pixel'
import Bounds from './Bounds'

function extractLng(orgLngLat: any): number {
  if (typeof orgLngLat.getLng === 'function') return orgLngLat.getLng()
  if (typeof orgLngLat.lng === 'function') return orgLngLat.lng()
  return orgLngLat.lng
}

function extractLat(orgLngLat: any): number {
  if (typeof orgLngLat.getLat === 'function') return orgLngLat.getLat()
  if (typeof orgLngLat.lat === 'function') return orgLngLat.lat()
  return orgLngLat.lat
}

export default {
  convertLngLat(orgLngLat: any) {
    return new LngLat(extractLng(orgLngLat), extractLat(orgLngLat))
  },
  convertPixel(orgPixel: any) {
    const x = typeof orgPixel.getX === 'function' ? orgPixel.getX() : orgPixel.x
    const y = typeof orgPixel.getY === 'function' ? orgPixel.getY() : orgPixel.y
    return new Pixel(x, y)
  },
  convertBounds(boundsObj: any) {
    const sw = boundsObj.getSouthWest()
    const ne = boundsObj.getNorthEast()
    const southWest = new LngLat(extractLng(sw), extractLat(sw))
    const northEast = new LngLat(extractLng(ne), extractLat(ne))
    return new Bounds(southWest, northEast)
  },
}
