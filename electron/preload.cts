// Sandboxed preload: CommonJS, and it may require nothing but 'electron'. The bridge types are
// imported as types only, so nothing else ends up in the emitted file.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'

import type { CompanionEvent, LeafScreenBridge, IpcChannel, UpdateStatus } from './bridge'

const invoke = <T,>(channel: IpcChannel, ...args: unknown[]): Promise<T> =>
  ipcRenderer.invoke(channel, ...args) as Promise<T>

const bridge: LeafScreenBridge = {
  isDesktop: true,
  companion: {
    start: (code) => invoke('companion:start', code),
    stop: () => invoke('companion:stop'),
    send: (peerId, data) => invoke('companion:send', peerId, data),
    setImage: (id, data, mime) => invoke('companion:set-image', id, data, mime),
    onEvent(listener) {
      const channel: IpcChannel = 'companion:event'
      const forward = (_event: IpcRendererEvent, event: CompanionEvent) => listener(event)
      ipcRenderer.on(channel, forward)
      return () => {
        ipcRenderer.removeListener(channel, forward)
      }
    },
  },
  getVersion: () => invoke('app:version'),
  listDisplays: () => invoke('displays:list'),
  getDisplayPreference: () => invoke('displays:get-preference'),
  setDisplayPreference: (displayId) => invoke('displays:set-preference', displayId),
  openDisplay: () => invoke('display:open'),
  closeDisplay: () => invoke('display:close'),
  getUpdateStatus: () => invoke('update:get-status'),
  installUpdate: () => invoke('update:install'),
  saveLeafFile: (suggestedName, data) => invoke('file:save-leaf', suggestedName, data),
  onUpdateStatus(listener) {
    const channel: IpcChannel = 'update:status'
    const forward = (_event: IpcRendererEvent, status: UpdateStatus) => listener(status)
    ipcRenderer.on(channel, forward)
    return () => {
      ipcRenderer.removeListener(channel, forward)
    }
  },
}

contextBridge.exposeInMainWorld('leafScreen', bridge)
