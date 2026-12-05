import { describe, expect, it } from 'vitest'
import { parseCsvObjects, toCsv } from './csv'

describe('csv helpers', () => {
  it('escapes commas, quotes, and newlines when serializing CSV', () => {
    const output = toCsv(
      ['Name', 'Notes'],
      [['School, "North"', 'Line 1\nLine 2']]
    )
    expect(output).toBe('Name,Notes\r\n"School, ""North""","Line 1\nLine 2"')
  })

  it('parses header-mapped CSV rows with quoted fields', () => {
    const rows = parseCsvObjects(
      'full_name,grade_level,gender\n"Abebe, Bikila",7,male\nSamira Hassan,9,female\n'
    )
    expect(rows).toHaveLength(2)
    expect(rows[0]).toEqual({ full_name: 'Abebe, Bikila', grade_level: '7', gender: 'male' })
    expect(rows[1]).toEqual({ full_name: 'Samira Hassan', grade_level: '9', gender: 'female' })
  })
})
