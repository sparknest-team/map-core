import {PoiInfo} from './PoiInfo'
import {SuggestInfo} from './SuggestInfo'

export class SearchResult<T> {
  public list!: T[]
  public type!: string
}
