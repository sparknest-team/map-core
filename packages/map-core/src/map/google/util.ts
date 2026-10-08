import LngLat from './LngLat'
import Pixel from './Pixel'
import Bounds from './Bounds'

export default {
  convertLngLat(orgLngLat: any) {
    const getLng = orgLngLat.getLng || orgLngLat.lng
    const getLat = orgLngLat.getLat || orgLngLat.lat
    return new LngLat(getLng(), getLat())
  },
  convertPixel(orgPixel: any) {
    return new Pixel(orgPixel.getX(), orgPixel.getY())
  },
  convertBounds(boundsObj: any) {
    const southWest = new LngLat(boundsObj.getSouthWest().lng(), boundsObj.getSouthWest().lat())
    const northEast = new LngLat(boundsObj.getNorthEast().lng(), boundsObj.getNorthEast().lat())
    return new Bounds(southWest, northEast)
  },
}
