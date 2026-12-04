import { describe, expect, it } from 'vitest'
import { getStockDelta } from './helpers'

describe('getStockDelta', () => {
  it('adds stock for deliveries and returns', () => {
    expect(getStockDelta('delivery', 100)).toBe(100)
    expect(getStockDelta('return', 12)).toBe(12)
  })

  it('subtracts stock for issues and losses', () => {
    expect(getStockDelta('issue', 40)).toBe(-40)
    expect(getStockDelta('loss', 5)).toBe(-5)
  })

  it('treats transfer and maintenance as zero stock delta', () => {
    expect(getStockDelta('transfer', 20)).toBe(0)
    expect(getStockDelta('maintenance', 8)).toBe(0)
  })
})
