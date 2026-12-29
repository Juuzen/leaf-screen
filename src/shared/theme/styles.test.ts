import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { STYLES } from './theme'

const styles = readFileSync('src/styles/styles.css', 'utf8')
const finish = readFileSync('src/styles/finish.css', 'utf8')
const fonts = readFileSync('src/fonts/styles.css', 'utf8')
// Cinzel comes with its own package (see main.tsx).
const included = ['Cinzel', ...[...fonts.matchAll(/font-family: '([^']+)'/g)].map((m) => m[1])]

describe('the styles', () => {
  it.each(STYLES)('%s is drawn, with a font the app includes', (style) => {
    const block = styles.split(`[data-style='${style}'] {`)[1]?.split('\n  }')[0]
    const font = /--game-font-display: '([^']+)'/.exec(block ?? '')?.[1]
    expect(included).toContain(font)
  })

  it('have a pixel finish, with a font the app includes', () => {
    const block = finish.split("[data-finish='pixel'] {")[1]?.split('\n  }')[0]
    const names = [...(block ?? '').matchAll(/--game-font-\w+: '([^']+)'/g)].map((m) => m[1])
    // One font for names, titles and text: never two in the same window.
    expect(names).toHaveLength(3)
    expect(new Set(names).size).toBe(1)
    expect(included).toContain(names[0])
  })

  it.each([
    ['styles.css', styles],
    ['finish.css', finish],
  ])('%s leaves the fonts of the console alone', (_, css) => {
    expect(css).not.toMatch(/--(console-)?font-/)
  })

  it('have a motif that stays in the background', () => {
    // Only the motifs use a transparent grey.
    const greys = /(?:stroke|fill)-opacity='([\d.]+)'|rgba\(170, 170, 170, ([\d.]+)\)/g
    const strengths = [...(styles + finish).matchAll(greys)].map((m) => Number(m[1] ?? m[2]))
    expect(strengths.length).toBeGreaterThanOrEqual(STYLES.length)
    expect(Math.max(...strengths)).toBeLessThanOrEqual(0.06)
  })

  // The build lists the licenses of what JavaScript imports: it does not see these fonts.
  it('come with the licenses of their fonts', () => {
    const licenses = readFileSync('public/licenses/style-fonts.txt', 'utf8')
    const packages = [...fonts.matchAll(/@fontsource\/[\w-]+/g)].map(([name]) => name)
    expect(packages.length).toBeGreaterThan(0)
    for (const name of packages) expect(licenses).toContain(name)
  })
})
