import { describe, it, expect } from 'vitest'
import { isBlank, coerceWeight, coerceRung, coerceNumber, coerceText } from './coerce.js'

/*
 * These exist because Vue's v-model on `<input type="number">` yields a NUMBER
 * once the user types, the empty STRING when they clear the field, and whatever
 * the initial binding was before either. Code that assumed a string here made
 * editing a logged day throw and silently do nothing.
 */
const NUMBER_INPUT_SHAPES = [
  ['', null],
  [null, null],
  [undefined, null],
  ['72.5', 72.5],
  [72.5, 72.5],
]

describe('isBlank', () => {
  it('treats null, undefined and empty string as blank', () => {
    expect(isBlank(null)).toBe(true)
    expect(isBlank(undefined)).toBe(true)
    expect(isBlank('')).toBe(true)
    expect(isBlank('   ')).toBe(true)
  })

  it('does not treat zero as blank', () => {
    expect(isBlank(0)).toBe(false)
    expect(isBlank('0')).toBe(false)
  })
})

describe('coerceWeight', () => {
  it.each(NUMBER_INPUT_SHAPES)('handles %o from a number input', (input, expected) => {
    expect(coerceWeight(input)).toBe(expected)
  })

  it('rejects non-positive and unparseable weights', () => {
    expect(coerceWeight(0)).toBeNull()
    expect(coerceWeight(-5)).toBeNull()
    expect(coerceWeight('heavy')).toBeNull()
    expect(coerceWeight(NaN)).toBeNull()
    expect(coerceWeight(Infinity)).toBeNull()
  })
})

describe('coerceRung', () => {
  it('accepts both the string and number forms', () => {
    expect(coerceRung('12')).toBe(12)
    expect(coerceRung(12)).toBe(12)
  })

  it('never turns a blank field into rung 0', () => {
    expect(coerceRung('')).toBeNull()
    expect(coerceRung(null)).toBeNull()
    expect(coerceRung(undefined)).toBeNull()
  })

  it('keeps a deliberate rung 0', () => {
    expect(coerceRung(0)).toBe(0)
    expect(coerceRung('0')).toBe(0)
  })

  it('clamps to the 0..48 ladder and rounds', () => {
    expect(coerceRung(99)).toBe(48)
    expect(coerceRung(-3)).toBe(0)
    expect(coerceRung(12.6)).toBe(13)
  })

  it('rejects unparseable input', () => {
    expect(coerceRung('high')).toBeNull()
  })
})

describe('coerceNumber', () => {
  it('keeps zero and negatives, unlike coerceWeight', () => {
    expect(coerceNumber(0)).toBe(0)
    expect(coerceNumber(-500)).toBe(-500)
    expect(coerceNumber('-500')).toBe(-500)
  })

  it('returns null for blank and unparseable input', () => {
    expect(coerceNumber('')).toBeNull()
    expect(coerceNumber(null)).toBeNull()
    expect(coerceNumber('abc')).toBeNull()
  })
})

describe('coerceText', () => {
  it('trims and stringifies', () => {
    expect(coerceText('  hi  ')).toBe('hi')
    expect(coerceText(42)).toBe('42')
  })

  it('maps null and undefined to empty', () => {
    expect(coerceText(null)).toBe('')
    expect(coerceText(undefined)).toBe('')
  })
})
