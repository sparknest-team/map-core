import LngLat from './LngLat'
import Pixel from './Pixel'

export default {
  convertLngLat(orgLngLat: any) {
    return new LngLat(orgLngLat.getLng(), orgLngLat.getLat())
  },
  convertPixel(orgPixel: any) {
    return new Pixel(orgPixel.getX(), orgPixel.getY())
  },
}
