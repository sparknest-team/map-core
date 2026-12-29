import LngLat from './LngLat'
import Pixel from './Pixel'
import Bounds from './Bounds'

export default {
  convertLngLat(orgLngLat: any): LngLat {
    if (orgLngLat instanceof LngLat) return orgLngLat
    return LngLat.fromNative(orgLngLat)
  },
  convertPixel(orgPixel: any): Pixel {
    const x = typeof orgPixel.getX === 'function' ? orgPixel.getX() : orgPixel.x
    const y = typeof orgPixel.getY === 'function' ? orgPixel.getY() : orgPixel.y
    return new Pixel(x, y)
  },
  convertBounds(boundsObj: any): Bounds {
    return new Bounds(
      LngLat.fromNative(boundsObj.getSouthWest()),
      LngLat.fromNative(boundsObj.getNorthEast()),
    )
  },
}
