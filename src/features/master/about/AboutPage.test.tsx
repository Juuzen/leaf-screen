import { readFileSync } from 'node:fs'

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FABULA_LICENSE_URL, ISSUES_URL, REPOSITORY_URL } from '@/app/platform/desktop'

import { renderMaster } from '../renderMaster.test-utils'

describe('About', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('opens from the menu, without a shortcut', async () => {
    const router = renderMaster('/master/settings')
    const link = await screen.findByRole('link', { name: 'Informazioni' })
    expect(link).not.toHaveAttribute('aria-keyshortcuts')
    await userEvent.click(link)
    await waitFor(() => expect(router.state.location.pathname).toBe('/master/about'))
    expect(screen.getByRole('heading', { name: 'Informazioni', level: 2 })).toBeInTheDocument()
  })

  it('says which version this is, and where the project lives', () => {
    renderMaster('/master/about')
    const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
    const project = screen.getByRole('region', { name: 'Leaf Screen' })
    expect(project).toHaveTextContent(`Versione ${version}`)
    expect(project).toHaveTextContent('Michele Rega')
    const link = (name: string) => within(project).getByRole('link', { name })
    expect(link('Pagina del progetto')).toHaveAttribute('href', REPOSITORY_URL)
    expect(link('Segnala un problema')).toHaveAttribute('href', ISSUES_URL)
  })

  it('says what the app requires and under which license, next to its logo', () => {
    renderMaster('/master/about')
    const row = screen.getByRole('region', { name: 'Licenza di Fabula Ultima' })
    expect(within(row).getByRole('img', { name: 'Powered by Fabula Ultima' })).toBeInTheDocument()
    expect(row).toHaveTextContent('non è affiliata a Need Games né a Rooster Games')
    expect(row).toHaveTextContent('richiede il Manuale Base di Fabula Ultima')
    expect(row).not.toHaveTextContent('$t(')
    const link = within(row).getByRole('link')
    expect(link).toHaveAttribute('href', FABULA_LICENSE_URL)
    expect(link).toHaveTextContent(FABULA_LICENSE_URL)
  })

  it('says what is made with AI', () => {
    renderMaster('/master/about')
    const row = screen.getByRole('region', { name: 'Intelligenza artificiale' })
    expect(row).toHaveTextContent('generato con l’intelligenza artificiale')
  })

  it('credits the assets and the libraries, each with its license', () => {
    renderMaster('/master/about')
    const credits = (region: string, list: string) =>
      within(within(screen.getByRole('region', { name: region })).getByRole('list', { name: list }))
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    expect(credits('Asset inclusi', 'Font')).toContain('Credit ValleyCC0 1.0')
    expect(credits('Asset inclusi', 'Effetti')).toContain('PixelFxMIT')
    expect(credits('Asset inclusi', 'Icone')).toEqual(['LucideISC'])
    expect(credits('Librerie', 'Librerie')).toContain('DexieApache 2.0')
  })

  it('shows the full licenses, once opened', async () => {
    const fetchFile = vi.fn<(url: string) => Promise<Response>>(
      async (url) => new Response(`text of ${url}`),
    )
    vi.stubGlobal('fetch', fetchFile)
    renderMaster('/master/about')
    const summary = screen.getByText('Testi completi delle licenze')
    expect(fetchFile).not.toHaveBeenCalled()
    await userEvent.click(summary)
    const licenses = await screen.findByText(/licenses\/pixelfx\.txt/)
    expect(licenses).toHaveTextContent('licenses/credit-valley.txt')
    expect(licenses).toHaveTextContent('licenses/fabula-ultima-icons.txt')
    expect(licenses).toHaveTextContent('licenses/style-fonts.txt')
    expect(licenses).toHaveTextContent('licenses/other-libraries.txt')
    expect(licenses).toHaveTextContent('licenses/libraries.md')
  })

  it('says so when the licenses cannot be read', async () => {
    // The dev server answers with the page itself for a file that only a build writes.
    const page = { headers: { 'content-type': 'text/html' } }
    vi.stubGlobal('fetch', async () => new Response('<!doctype html>', page))
    renderMaster('/master/about')
    await userEvent.click(screen.getByText('Testi completi delle licenze'))
    expect(await screen.findByText('Licenze non disponibili.')).toBeInTheDocument()
  })
})
