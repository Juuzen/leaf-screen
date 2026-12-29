import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Read from the disk: the tests' Vite empties every stylesheet it is asked for.
const css = (path: string) => readFileSync(path, 'utf8')
const sizes = (text: string) =>
  Object.fromEntries(
    [...text.matchAll(/(--text-[a-z0-9]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]),
  )
const block = (selector: string) => {
  const rest = css('src/index.css').split(`${selector} {`)[1] ?? ''
  return sizes(rest.slice(0, rest.indexOf('}')))
}
const TAILWIND = sizes(css('node_modules/tailwindcss/theme.css'))
const px = (rem: string | undefined) => parseFloat(rem ?? '') * 16

const STEPS = ['--text-xs', '--text-sm', '--text-base', '--text-lg', '--text-xl']

describe('text sizes', () => {
  it('are one pixel larger on the console, up to 20px', () => {
    const sizesNow = block('@theme')
    expect(Object.keys(sizesNow)).toEqual(STEPS)
    expect(STEPS.map((s) => px(sizesNow[s]) - px(TAILWIND[s]))).toEqual([1, 1, 1, 1, 1])
  })

  it('stay as they were on the stage, which is laid out in its own pixels', () => {
    const stage = block('.game-fonts')
    expect(STEPS.map((s) => stage[s])).toEqual(STEPS.map((s) => TAILWIND[s]))
  })
})
