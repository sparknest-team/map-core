import type { AdcodeResolver } from './adcode-resolver'
import type { CoordCodec } from './coord-codec'
import { createAbortError, MapError, toMapError } from './errors'
import {
  executeReverseGeocode,
  normalizeGeocoderConfig,
  withAbortSignal,
} from './geocoder-pipeline'
import { normalizeLngLat, type LngLatInput } from './geo'
import type {
  GeocodeOptions,
  GeocodeResult,
  GeocoderConfig,
  GeocoderObjectConfig,
  MapCapabilities,
  MapServices,
  PoiItem,
  SearchHandler,
  SearchOptions,
  SearchResponse,
  VendorId,
} from './types'
import type { ServiceDriver } from '../driver/types'

export interface SharedServicesContext {
  readonly vendor: VendorId
  readonly codec: CoordCodec
  readonly capabilities: MapCapabilities
  readonly serviceDriver?: ServiceDriver
  readonly geocoderConfig: GeocoderObjectConfig
  readonly searchHandler?: SearchHandler
  isDestroyed: () => boolean
}

export function normalizeSearchResponse(
  raw: SearchResponse | readonly PoiItem[],
  page: number,
  pageSize: number,
): SearchResponse {
  if (Array.isArray(raw)) {
    return {
      items: raw,
      page,
      pageSize,
    }
  }
  const resp = raw as SearchResponse
  return {
    items: resp.items ?? [],
    total: resp.total,
    page: resp.page ?? page,
    pageSize: resp.pageSize ?? pageSize,
    hasMore: resp.hasMore,
  }
}

export function buildMapServices(ctx: SharedServicesContext): Omit<MapServices, 'destroy'> {
  const { vendor, codec, capabilities, serviceDriver, geocoderConfig, searchHandler } = ctx

  const assertAlive = () => {
    if (ctx.isDestroyed()) {
      throw new MapError('DISPOSED', `map instance for "${vendor}" has been destroyed`, { vendor })
    }
  }

  return {
    vendor,
    coordinateType: codec.externalCrs,
    capabilities,

    async search(keyword: string, options: SearchOptions = {}): Promise<SearchResponse> {
      assertAlive()
      const trimmed = typeof keyword === 'string' ? keyword.trim() : ''
      const page = options.page && options.page > 0 ? options.page : 1
      const pageSize = options.pageSize && options.pageSize > 0 ? options.pageSize : 10
      const signal = options.signal ?? new AbortController().signal

      if (signal.aborted) {
        throw createAbortError('Search request was aborted', vendor)
      }
      if (!trimmed) {
        return { items: [], page, pageSize }
      }

      if (searchHandler) {
        try {
          const raw = await withAbortSignal(
            Promise.resolve(
              searchHandler(trimmed, { ...options, page, pageSize, signal }),
            ),
            signal,
            vendor,
          )
          return normalizeSearchResponse(raw, page, pageSize)
        } catch (err) {
          throw toMapError(err, 'SEARCH_FAILED', `[map-core] search handler failed for "${vendor}"`, {
            vendor,
          })
        }
      }

      if (!serviceDriver?.search) {
        throw new MapError(
          'UNSUPPORTED_CAPABILITY',
          `provider "${vendor}" does not implement search`,
          { vendor },
        )
      }

      try {
        const res = await withAbortSignal(
          serviceDriver.search(trimmed, { ...options, page, pageSize, signal }),
          signal,
          vendor,
        )
        const items = res.items.map((item) =>
          item.location
            ? { ...item, location: codec.fromNative(item.location) }
            : item,
        )
        return {
          ...res,
          items,
          page: res.page ?? page,
          pageSize: res.pageSize ?? pageSize,
        }
      } catch (err) {
        throw toMapError(err, 'SEARCH_FAILED', `[map-core] search failed for "${vendor}"`, {
          vendor,
        })
      }
    },

    async resolvePoiDetail(poi: PoiItem, options: GeocodeOptions = {}): Promise<PoiItem> {
      assertAlive()
      const signal = options.signal ?? new AbortController().signal
      if (signal.aborted) {
        throw createAbortError('resolvePoiDetail request was aborted', vendor)
      }
      if (!poi.needsDetail || !serviceDriver?.resolvePoiDetail) {
        return poi
      }
      try {
        const detailed = await withAbortSignal(
          serviceDriver.resolvePoiDetail(poi, { signal }),
          signal,
          vendor,
        )
        return {
          ...poi,
          ...detailed,
          location: detailed.location ? codec.fromNative(detailed.location) : poi.location,
          needsDetail: false,
        }
      } catch (err) {
        throw toMapError(
          err,
          'SEARCH_FAILED',
          `[map-core] resolvePoiDetail failed for "${vendor}"`,
          { vendor },
        )
      }
    },

    async reverseGeocode(position: LngLatInput, options: GeocodeOptions = {}): Promise<GeocodeResult> {
      assertAlive()
      const externalPos = normalizeLngLat(position)
      return executeReverseGeocode({
        externalPos,
        vendor,
        codec,
        config: geocoderConfig,
        serviceDriver,
        signal: options.signal,
      })
    },
  }
}

export function createGeocoderConfigForInstance(
  geocoder?: GeocoderConfig,
  adcodeResolver?: AdcodeResolver,
): GeocoderObjectConfig {
  return normalizeGeocoderConfig(geocoder, adcodeResolver)
}
