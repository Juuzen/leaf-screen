import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { LeafScreenBridge } from '@/app/platform/desktop'
import { battleStore, showStore } from '@/app/store'
import { createEmptyBattle, createEmptyShow } from '@/domain'
import { startEncounterCommand } from '@/domain/encounter.test-utils'

import { renderMaster } from '../renderMaster.test-utils'

/** The GM closes the window; returns whether it closes at once. */
function closeWindow(): boolean {
  let closes = true
  act(() => {
    closes = window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
  })
  return closes
}

const desktop = {
  isDesktop: true,
  getUpdateStatus: async () => ({ state: 'ready', version: '9.0.0' }),
  onUpdateStatus: () => () => {},
  installUpdate: vi.fn<LeafScreenBridge['installUpdate']>(async () => {}),
} as Partial<LeafScreenBridge> as LeafScreenBridge

const fight = () => act(() => void battleStore.getState().dispatch(startEncounterCommand()))
const question = () => screen.queryByRole('alertdialog', { name: 'Chiudere a battaglia in corso?' })

beforeEach(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
  localStorage.clear()
  battleStore.setState({ battle: createEmptyBattle(), lastError: null })
  showStore.setState({ show: createEmptyShow() })
  window.leafScreen = desktop
})

afterEach(() => {
  delete window.leafScreen
  vi.restoreAllMocks()
})

describe('closing the app', () => {
  it('asks nothing without a battle in progress', () => {
    renderMaster()
    expect(closeWindow()).toBe(true)
    expect(question()).not.toBeInTheDocument()
  })

  it('in a battle it asks first, and the battle can go on', async () => {
    const close = vi.spyOn(window, 'close').mockImplementation(() => {})
    renderMaster()
    fight()
    expect(closeWindow()).toBe(false)
    expect(question()).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Continua la battaglia' }))
    expect(question()).not.toBeInTheDocument()
    expect(battleStore.getState().battle.phase).toBe('active')
    expect(close).not.toHaveBeenCalled()
  })

  it('stops everything and closes when the GM says so', async () => {
    const close = vi.spyOn(window, 'close').mockImplementation(() => {})
    renderMaster()
    fight()
    closeWindow()
    await userEvent.click(screen.getByRole('button', { name: 'Interrompi e chiudi' }))
    await waitFor(() => expect(close).toHaveBeenCalledOnce())
    expect(battleStore.getState().battle.phase).toBe('idle')
    expect(showStore.getState().show.mode).toBe('scene')
    // The second time nothing holds it back.
    expect(closeWindow()).toBe(true)
  })

  it('asks before the restart of an update too', async () => {
    renderMaster()
    fight()
    await userEvent.click(await screen.findByRole('button', { name: 'Riavvia e aggiorna' }))
    expect(desktop.installUpdate).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Interrompi e chiudi' }))
    await waitFor(() => expect(desktop.installUpdate).toHaveBeenCalledOnce())
  })

  it('in the browser leaves the question to the browser', () => {
    delete window.leafScreen
    renderMaster()
    fight()
    expect(closeWindow()).toBe(false)
    expect(question()).not.toBeInTheDocument()
  })
})
