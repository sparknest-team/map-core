import LngLat from './LngLat'
import Pixel from './Pixel'

export default {
  convertLngLat(orgLngLat: any) {
    const lng = typeof orgLngLat.getLng === 'function' ? orgLngLat.getLng() : orgLngLat.lng
    const lat = typeof orgLngLat.getLat === 'function' ? orgLngLat.getLat() : orgLngLat.lat
    return new LngLat(lng, lat)
  },
  convertPixel(orgPixel: any) {
    const x = typeof orgPixel.getX === 'function' ? orgPixel.getX() : orgPixel.x
    const y = typeof orgPixel.getY === 'function' ? orgPixel.getY() : orgPixel.y
    return new Pixel(x, y)
  },
}
