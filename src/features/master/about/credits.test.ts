import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { CREDITS } from './credits'

/** What builds and checks the app, without ending up in it. */
const TOOLS = [
  '@testing-library/jest-dom',
  '@testing-library/react',
  '@testing-library/user-event',
  '@types/node',
  '@types/react',
  '@types/react-dom',
  '@vitejs/plugin-react',
  'electron-builder',
  'fake-indexeddb',
  'husky',
  'jsdom',
  'lint-staged',
  'oxlint',
  'prettier',
  'prettier-plugin-tailwindcss',
  'typescript',
  'vite',
  'vitest',
]

describe('credits', () => {
  it('name every package the app is made of', () => {
    const { dependencies, devDependencies } = JSON.parse(readFileSync('package.json', 'utf8')) as {
      dependencies: Record<string, string>
      devDependencies: Record<string, string>
    }
    const credited = Object.values(CREDITS).flatMap((group) =>
      group.flatMap((credit) => credit.packages ?? []),
    )
    expect([...credited, ...TOOLS].sort()).toEqual(
      Object.keys({ ...dependencies, ...devDependencies }).sort(),
    )
  })
})
