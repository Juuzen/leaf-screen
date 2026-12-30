import { describe, expect, it } from 'vitest'

import { addLabel, MAX_LABEL, MAX_LABELS } from './labels'

describe('labels of an encounter', () => {
  it('are added trimmed, each once whatever its capitals', () => {
    expect(addLabel(['porto'], '  boss ')).toEqual(['porto', 'boss'])
    expect(addLabel(['porto'], 'Porto')).toEqual(['porto'])
    expect(addLabel(['porto'], '   ')).toEqual(['porto'])
  })

  it('are spelled as in the other encounters, so the filter finds them together', () => {
    expect(addLabel([], 'PORTO', ['boss', 'Porto'])).toEqual(['Porto'])
  })

  it('stay within their limits', () => {
    const full = Array.from({ length: MAX_LABELS }, (_, i) => `e${i}`)
    expect(addLabel(full, 'una in più')).toEqual(full)
    expect(addLabel([], 'x'.repeat(50))[0]).toHaveLength(MAX_LABEL)
  })
})
