import LngLat from './LngLat'
import Pixel from './Pixel'

export default {
  convertLngLat(orgLngLat: any): LngLat {
    if (orgLngLat instanceof LngLat) return orgLngLat
    if (typeof orgLngLat?.getLng === 'function' && typeof orgLngLat?.getLat === 'function') {
      return new LngLat(orgLngLat.getLng(), orgLngLat.getLat())
    }
    return LngLat.fromNative(orgLngLat)
  },
  convertPixel(orgPixel: any): Pixel {
    const x = typeof orgPixel.getX === 'function' ? orgPixel.getX() : orgPixel.x
    const y = typeof orgPixel.getY === 'function' ? orgPixel.getY() : orgPixel.y
    return new Pixel(x, y)
  },
}
