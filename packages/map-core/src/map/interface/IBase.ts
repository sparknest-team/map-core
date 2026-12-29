import type { VendorId } from '../../types'

export interface IBase {
  readonly vendor?: VendorId
  getOrg(): any
}
