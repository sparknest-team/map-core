/**
 * 腾讯地图 GL（`TMap`）搜索服务：
 * - 关键词建议：`TMap.service.Suggestion`（原生 Promise 接口，直接返回经纬度、省市区及实时 6 位 `adcode`）；
 * - 逆地理解析：由基类 `SearchServiceBasic` 统一调度（`handler` → `TMap.service.Geocoder` 原生实时 `adcode`）；
 * - 权限提示：`TMap.service.*` 在腾讯底层跨域调用 WebService 接口，需在腾讯位置服务控制台为该 Key 勾选开启
 *   「WebServiceAPI（域名白名单）」，或由业务传入自定义 `search` / `geocoder` 函数接管。
 */
import { MapError } from '../../errors'
import type { ISearchService, SearchCompleteCallback } from '../interface/ISearchService'
import type { SearchServiceOptions } from '../base/SearchServiceBasic'
import SearchServiceBasic from '../base/SearchServiceBasic'
import { PoiInfo } from '../base/PoiInfo'
import { SearchResult } from '../base/SearchResult'
import { fromVendorNativeCoords } from '../base/vendor-coord'
import { getVendorNamespace } from '../vendor-ns'

function formatQqmapglServiceError(status: unknown, message: unknown): MapError {
  const code = typeof status === 'number' ? status : Number(status)
  const msg = typeof message === 'string' && message ? message : 'unknown TMap.service error'
  if (code === 110 || code === 120 || code === 121 || /WebService|未被授权|key/i.test(msg)) {
    return new MapError(
      `[map-core] qqmapgl TMap.service error (status=${String(status)}: ${msg}). Enable "WebServiceAPI (域名白名单)" for this Key in Tencent LBS Console, or provide custom search/geocoder functions.`,
    )
  }
  return new MapError(`[map-core] qqmapgl TMap.service failed (status=${String(status)}: ${msg})`)
}

export default class SearchService extends SearchServiceBasic implements ISearchService {
  private readonly defaultComplete?: SearchCompleteCallback
  private readonly errorCallback?: (result: unknown, status: string) => void
  private readonly locationOption?: string
  private readonly autoExtendOption?: boolean
  private pageSize = 10
  private pageIndex = 1

  constructor(options: SearchServiceOptions = {}) {
    super()
    this.vendorName = 'qqmapgl'
    this.applyCommonOptions(options)
    this.defaultComplete = options.complete
    this.errorCallback = options.error
    this.locationOption = options.location
    this.autoExtendOption = options.autoExtend
    this.tryInitSuggestion()
  }

  private tryInitSuggestion(): any {
    if (this.self) return this.self
    const SuggestionCtor = getVendorNamespace('qqmapgl').service?.Suggestion
    if (!SuggestionCtor) return undefined
    const params: Record<string, unknown> = {
      pageSize: this.pageSize,
    }
    if (this.locationOption) {
      params.region = this.locationOption
    }
    if (typeof this.autoExtendOption === 'boolean') {
      params.regionFix = !this.autoExtendOption
    }
    this.self = new SuggestionCtor(params)
    return this.self
  }

  private ensureSuggestion(): any {
    const svc = this.tryInitSuggestion()
    if (!svc) {
      throw new MapError(
        '[map-core] qqmapgl TMap.service.Suggestion is unavailable; ensure "service" library is loaded',
      )
    }
    return svc
  }

  public search(keyword: string, complete?: SearchCompleteCallback): void {
    this.keyword = keyword
    if (!keyword) {
      this.cancelPendingSearch()
      return
    }
    const cb = complete ?? this.defaultComplete
    this.scheduleSearch(() => {
      let suggestion: any
      try {
        suggestion = this.ensureSuggestion()
      } catch (err) {
        this.errorCallback?.(err, 'error')
        const empty = new SearchResult<PoiInfo>()
        empty.list = []
        empty.type = 'poi'
        cb?.(empty, 'error')
        return
      }

      Promise.resolve(
        suggestion.getSuggestions({
          keyword,
          pageIndex: this.pageIndex,
          pageSize: this.pageSize,
        }),
      )
        .then((res: any) => {
          const resultList = new SearchResult<PoiInfo>()
          resultList.list = []
          resultList.type = 'poi'

          if (typeof res?.status === 'number' && res.status !== 0) {
            // 无数据（如无匹配词）不抛权限异常，正常返回空列表
            if (res.status === 301 || res.data?.length === 0) {
              cb?.(resultList, 'success')
              return
            }
            const err = formatQqmapglServiceError(res.status, res.message)
            this.errorCallback?.(err, 'error')
            cb?.(resultList, 'error')
            return
          }

          const items: any[] = Array.isArray(res?.data) ? res.data : []
          for (const poi of items) {
            const rawLat =
              typeof poi?.location?.getLat === 'function'
                ? poi.location.getLat()
                : poi?.location?.lat
            const rawLng =
              typeof poi?.location?.getLng === 'function'
                ? poi.location.getLng()
                : poi?.location?.lng
            if (typeof rawLng !== 'number' || typeof rawLat !== 'number') continue

            const poiInfo = new PoiInfo()
            poiInfo.type = 'poi'
            poiInfo.name = poi.title || poi.name || ''
            poiInfo.address = poi.address || poiInfo.name
            if (typeof poi.city === 'string') poiInfo.city = poi.city
            if (poi.adcode != null && String(poi.adcode).trim()) {
              poiInfo.adcode = String(poi.adcode).trim()
            }
            if (typeof poi.province === 'string' && poi.province) {
              ;(poiInfo as Record<string, any>).province = poi.province
            }
            const [lng, lat] = fromVendorNativeCoords('qqmapgl', rawLng, rawLat, this.coordinateType)
            poiInfo.longitude = lng
            poiInfo.latitude = lat
            resultList.list.push(poiInfo)
          }
          cb?.(resultList, 'success')
        })
        .catch((rawErr: any) => {
          const err =
            rawErr instanceof Error
              ? rawErr
              : formatQqmapglServiceError(rawErr?.status ?? 'ERR', rawErr?.message ?? String(rawErr))
          this.errorCallback?.(err, 'error')
          const empty = new SearchResult<PoiInfo>()
          empty.list = []
          empty.type = 'poi'
          cb?.(empty, 'error')
        })
    })
  }

  public setPageSize(pageSize: number): void {
    this.pageSize = pageSize
    if (this.self) {
      this.self.pageSize = pageSize
    }
  }

  public setPageNumber(pageNumber: number): void {
    this.pageIndex = Math.max(1, pageNumber)
  }
}
