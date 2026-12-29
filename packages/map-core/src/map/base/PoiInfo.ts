export class PoiInfo {
  public type!: string
  public address!: string
  public countryCode!: string
  public adcode!: string
  public city!: string
  public name!: string
  public longitude!: number
  public latitude!: number
  public placeId!: string
  public updatePlaceDetail?: () => Promise<PoiInfo>
}
