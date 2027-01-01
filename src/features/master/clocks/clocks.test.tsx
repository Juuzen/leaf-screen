import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { library } from '@/app/library/library'
import { battleStore, showStore } from '@/app/store'
import { createEmptyBattle, createEmptyShow, createNarrativeScene } from '@/domain'
import { DEFAULT_THEME } from '@/shared/theme/theme'
import { setTheme, useTheme } from '@/shared/theme/themeStore'

import { renderMaster } from '../renderMaster.test-utils'

const clocks = () => library.listClocks()
const onScreen = () => showStore.getState().show.clocks
const add = (name: string, done = 0, sceneId: string | null = null) =>
  library.addClock({ name, description: '', total: 6, done, sceneId })
const row = async (name: string) => (await screen.findByText(name)).closest('li')!
const pickAction = async (user: ReturnType<typeof userEvent.setup>, name: string, item: string) => {
  await user.click(
    within(await row(name)).getByRole('button', { name: `Altre azioni per ${name}` }),
  )
  await user.click(screen.getByRole('menuitem', { name: item }))
}

beforeEach(async () => {
  localStorage.clear()
  setTheme(DEFAULT_THEME)
  battleStore.setState({ battle: createEmptyBattle(), lastError: null })
  showStore.setState({ show: createEmptyShow() })
  await Promise.all([
    library.db.clocks.clear(),
    library.db.scenes.clear(),
    library.db.areas.clear(),
  ])
  const area = await library.createArea('Porto')
  await library.addScene(createNarrativeScene('molo', 'Il molo'), area.id)
})

describe.each([
  ['the Regia', '/master/stage'],
  ['the Battle page', '/master/battle'],
  ['the section', '/master/clocks'],
])('the clocks in %s', (_, path) => {
  const open = async (user: ReturnType<typeof userEvent.setup>) => {
    renderMaster(path)
    if (path !== '/master/clocks') {
      await user.click(await screen.findByRole('button', { name: 'Orologi' }))
    }
  }

  it('are created, advanced, shown and edited', async () => {
    const user = userEvent.setup()
    await open(user)
    await user.click(await screen.findByRole('button', { name: 'Nuovo orologio' }))
    await user.type(screen.getByLabelText('Nome'), 'Assedio')
    const total = screen.getByLabelText('Successi, da 2 a 24')
    await user.clear(total)
    await user.type(total, '1')
    expect(screen.getByRole('button', { name: 'Crea' })).toBeDisabled()
    await user.clear(total)
    await user.type(total, '9')
    await user.click(screen.getByRole('button', { name: 'Crea' }))

    const assedio = within(await row('Assedio'))
    expect(assedio.getByRole('button', { name: 'Togli un successo a Assedio' })).toBeDisabled()
    await user.click(assedio.getByRole('button', { name: 'Aggiungi un successo a Assedio' }))
    expect(await screen.findByText('1/9')).toBeInTheDocument()
    expect(onScreen().notices).toHaveLength(1)

    const show = assedio.getByRole('button', { name: 'Mostra Assedio ai giocatori' })
    await waitFor(() => expect(show).toBeEnabled())
    await user.click(show)
    const [clock] = await clocks()
    expect(onScreen().window).toEqual({ clockId: clock!.id })
    await user.click(screen.getByRole('button', { name: 'Togli dallo schermo' }))
    expect(onScreen().window).toBeNull()

    await pickAction(user, 'Assedio', 'Modifica')
    await user.type(screen.getByLabelText('Nome'), ' finale')
    await user.selectOptions(await screen.findByLabelText('Appartiene a'), 'Il molo')
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    await waitFor(async () =>
      expect(await clocks()).toMatchObject([{ name: 'Assedio finale', sceneId: 'molo', done: 1 }]),
    )
  })

  it('are deleted once confirmed', async () => {
    const user = userEvent.setup()
    await add('Assedio')
    await open(user)
    await pickAction(user, 'Assedio', 'Elimina…')
    expect(await clocks()).toHaveLength(1)
    await user.click(screen.getByRole('menuitem', { name: 'Elimina «Assedio»' }))
    await waitFor(async () => expect(await clocks()).toEqual([]))
  })
})

describe('the clocks of the GM', () => {
  it('of a scene that is not on air are only in the section', async () => {
    const user = userEvent.setup()
    await add('Rituale', 0, 'molo')
    await add('Assedio')
    const router = renderMaster('/master/battle')
    await user.click(await screen.findByRole('button', { name: 'Orologi' }))
    await screen.findByText('Assedio')
    expect(screen.queryByText('Rituale')).not.toBeInTheDocument()
    await act(() => router.navigate('/master/clocks'))
    expect(await screen.findByRole('region', { name: 'Il molo' })).toHaveTextContent('Rituale')
  })

  it('move between the campaign and what is on air', async () => {
    const user = userEvent.setup()
    await add('Assedio')
    renderMaster('/master/clocks')
    await screen.findByText('Assedio')
    const { goLive } = await import('@/app/show/liveScene')
    await act(() => goLive('molo'))
    await pickAction(user, 'Assedio', 'Sposta in «Il molo»')
    expect(await screen.findByRole('region', { name: 'In onda: Il molo' })).toBeInTheDocument()
    await pickAction(user, 'Assedio', 'Sposta nella campagna')
    await waitFor(async () => expect((await clocks())[0]!.sceneId).toBeNull())
  })

  it('keep the completed ones apart, and reopen them', async () => {
    const user = userEvent.setup()
    await add('Assedio', 5)
    renderMaster('/master/clocks')
    await user.click(await screen.findByRole('button', { name: 'Aggiungi un successo a Assedio' }))
    const completed = await screen.findByRole('region', { name: 'Completati' })
    expect(
      within(completed).getByRole('button', { name: 'Mostra Assedio ai giocatori' }),
    ).toBeDisabled()
    await user.click(within(completed).getByRole('button', { name: 'Togli un successo a Assedio' }))
    expect(await screen.findByRole('region', { name: 'Campagna' })).toHaveTextContent('5/6')
  })

  it('cannot be touched while the party rests', async () => {
    await add('Assedio', 1)
    renderMaster('/master/clocks')
    await screen.findByText('Assedio')
    act(() => {
      showStore.getState().dispatch({
        type: 'START_REST',
        rest: { startedAt: Date.now(), endsAt: Date.now() + 60_000, message: true, fade: null },
      })
    })
    for (const button of within(await row('Assedio')).getAllByRole('button')) {
      expect(button).toBeDisabled()
    }
    expect(screen.getByRole('button', { name: 'Nuovo orologio' })).toBeDisabled()
  })

  it('have one shape, chosen here or in the settings', async () => {
    const user = userEvent.setup()
    renderMaster('/master/clocks')
    await user.click(await screen.findByRole('button', { name: 'Forma degli orologi' }))
    await user.click(screen.getByRole('radio', { name: 'Corona con numero' }))
    expect(useTheme.getState().clocks).toBe('ring')
  })

  it('have their place in the menu, and leave the shortcuts as they were', async () => {
    const user = userEvent.setup()
    const router = renderMaster('/master/clocks')
    const link = await screen.findByRole('link', { name: 'Orologi' })
    expect(link).not.toHaveAttribute('aria-keyshortcuts')
    await user.keyboard('{Alt>}0{/Alt}')
    expect(router.state.location.pathname).toBe('/master/settings')
  })
})
