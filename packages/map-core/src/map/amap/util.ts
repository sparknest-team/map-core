import LngLat from './LngLat'
import Pixel from './Pixel'
import Bounds from './Bounds'

export default {
  convertLngLat(orgLngLat: any): LngLat {
    if (orgLngLat instanceof LngLat) return orgLngLat
    return LngLat.fromNative(orgLngLat)
  },
  convertPixel(orgPixel: any): Pixel {
    const x = typeof orgPixel?.getX === 'function' ? orgPixel.getX() : Number(orgPixel?.x)
    const y = typeof orgPixel?.getY === 'function' ? orgPixel.getY() : Number(orgPixel?.y)
    return new Pixel(x, y)
  },
  convertBounds(boundsObj: any): Bounds {
    if (typeof boundsObj?.getSouthWest === 'function' && typeof boundsObj?.getNorthEast === 'function') {
      return new Bounds(
        LngLat.fromNative(boundsObj.getSouthWest()),
        LngLat.fromNative(boundsObj.getNorthEast()),
      )
    }
    const boundsLocal = boundsObj.bounds
    return new Bounds(LngLat.fromNative(boundsLocal[3]), LngLat.fromNative(boundsLocal[1]))
  },
}
