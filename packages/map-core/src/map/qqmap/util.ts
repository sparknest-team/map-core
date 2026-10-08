import LngLat from './LngLat'
import Pixel from './Pixel'
import Bounds from './Bounds'

export default {
  convertLngLat(orgLngLat: any) {
    return new LngLat(orgLngLat.getLng(), orgLngLat.getLat())
  },
  convertPixel(orgPixel: any) {
    return new Pixel(orgPixel.getX(), orgPixel.getY())
  },
  convertBounds(boundsObj: any) {
    const boundsLocal = boundsObj.bounds
    const southWest = new LngLat(boundsLocal[1].lng, boundsLocal[1].lat)
    const northEast = new LngLat(boundsLocal[3].lng, boundsLocal[3].lat)
    return new Bounds(southWest, northEast)
  },
}
