import { describe, expect, it } from 'vitest'
import { calculateFees } from '/server/src/services/payments-processing.ts'

describe('payment fee calculation', () => {
  it('splits gross into gateway fee, platform fee, and net', () => {
    expect(calculateFees(100000, 5)).toEqual({ gatewayFee: 700, platformFee: 5000, netAmount: 94300 })
  })

  it('rounds fees to whole rupiah', () => {
    expect(calculateFees(10000, 5)).toEqual({ gatewayFee: 70, platformFee: 500, netAmount: 9430 })
    expect(calculateFees(12345, 5)).toEqual({ gatewayFee: 86, platformFee: 617, netAmount: 11642 })
  })

  it('respects a custom platform fee percentage', () => {
    expect(calculateFees(200000, 10)).toEqual({ gatewayFee: 1400, platformFee: 20000, netAmount: 178600 })
  })

  it('never returns a negative net amount', () => {
    expect(calculateFees(1, 200).netAmount).toBe(0)
    expect(calculateFees(0, 5)).toEqual({ gatewayFee: 0, platformFee: 0, netAmount: 0 })
  })
})
