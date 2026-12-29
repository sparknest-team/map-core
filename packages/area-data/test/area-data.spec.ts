import { describe, expect, it } from 'vitest'
import { chinaAreaOptions, findAreaByCode, getChinaAreaOptions } from '../src/index'

describe('@sparknest/area-data', () => {
  it('builds a memoized { value, label, children } tree covering all 34 provincial divisions', () => {
    const tree = getChinaAreaOptions()
    expect(tree).toBe(chinaAreaOptions)
    expect(tree.length).toBe(34)

    const beijing = tree.find((p) => p.value === '110000')
    expect(beijing?.label).toBe('北京市')
    expect(beijing?.children?.[0]?.value).toBe('110100')
    expect(beijing?.children?.[0]?.children?.some((c) => c.value === '110101' && c.label === '东城区')).toBe(true)
  })

  it('includes provincial county-level cities, Chongqing counties, autonomous regions, and HK/MO/TW without self-nesting', () => {
    expect(findAreaByCode('310101')?.label).toBe('黄浦区')
    expect(findAreaByCode('419001')?.label).toBe('济源市')
    expect(findAreaByCode('419001')?.children).toBeUndefined()
    expect(findAreaByCode('429004')?.label).toBe('仙桃市')
    expect(findAreaByCode('500236')?.label).toBe('奉节县')
    expect(findAreaByCode('650102')?.label).toBe('天山区')
    expect(findAreaByCode('810101')?.label).toBe('中西区')
    expect(findAreaByCode('999999')).toBeUndefined()
  })
})
