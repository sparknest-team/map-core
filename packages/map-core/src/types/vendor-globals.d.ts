export {}

declare global {
  interface Window {
    _AMapSecurityConfig?: {
      securityJsCode?: string
      serviceHost?: string
    }
    AMap?: Record<string, any>
    BMapGL?: Record<string, any>
    TMap?: Record<string, any>
    qq?: { maps?: Record<string, any> }
    google?: { maps?: Record<string, any> }
  }
}
