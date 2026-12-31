/**
 * 厂商 SDK 全局对象的最小声明。
 * 各厂商 SDK 由加载器动态注入 script，全局命名空间均为弱类型；
 * 类型化门面由本包的 I* 接口与厂商适配层提供。
 */
export {}

declare global {
  interface Window {
    AMap?: any
    qq?: any
    TMap?: any
    google?: any
    BMapGL?: any
    BMapLib?: any
    _AMapSecurityConfig?: {
      securityJsCode?: string
      [key: string]: unknown
    }
  }
}
