// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { FABULA_LICENSE_URL, ISSUES_URL, isExternalLink, REPOSITORY_URL } from './externalLinks.js'

describe('the links that leave the app', () => {
  it('are the license of Fabula Ultima, the page of the project and its issues', () => {
    for (const url of [FABULA_LICENSE_URL, REPOSITORY_URL, ISSUES_URL]) {
      expect(isExternalLink(url)).toBe(true)
    }
  })

  it('are no others', () => {
    for (const url of [
      `${FABULA_LICENSE_URL}?x=1`,
      FABULA_LICENSE_URL.replace('https:', 'http:'),
      FABULA_LICENSE_URL.replace('need.games', 'need.games.example.com'),
      'https://need.games/',
      `${REPOSITORY_URL}/releases`,
      `${REPOSITORY_URL}?x=1`,
      'file:///C:/Windows/System32/calc.exe',
      '',
    ]) {
      expect(isExternalLink(url)).toBe(false)
    }
  })
})
