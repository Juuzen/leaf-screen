import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  applyShowCommand,
  createEmptyBattle,
  createEmptyShow,
  DEFAULT_FRAMING,
  createNarrativeScene,
  createWorldMap,
  DEFAULT_SHOW_DEFAULTS,
  DEFAULT_TRACK_INFO,
  resolveLiveScene,
  resolveMap,
  singleTrack,
  WHOLE_MAP,
  withPicture,
  type NarrativeScene,
  type ShowState,
} from '@/domain'
import { AssetResolverProvider } from '@/app/assets/AssetResolverProvider'
import type { ResolvedAsset } from '@/app/assets/assetResolver'
import type { AudioEngine } from '@/infra/audio/audioEngine'

import { ProgramScreen } from '../program/ProgramScreen'
import { VideoSoundContext } from './videoSound'

const files = (id: string): ResolvedAsset => ({
  url: `blob:${id}`,
  kind: id.endsWith('.mp4') ? 'video' : 'image',
})

function videoScene(id: string, videoAudio: boolean) {
  const base = createNarrativeScene(id, id) as NarrativeScene
  return resolveLiveScene(
    {
      ...base,
      areaId: 'a',
      order: 0,
      updatedAt: 0,
      media: { assetId: `${id}.mp4`, videoAudio, framing: DEFAULT_FRAMING },
      fadeSeconds: 3,
    },
    DEFAULT_SHOW_DEFAULTS,
  )
}

function fakeEngine() {
  const release = vi.fn<(seconds: number) => void>()
  const hush = vi.fn<(hushed: boolean) => void>()
  const attachElement = vi.fn<AudioEngine['attachElement']>(() => ({ hush, release }))
  return { engine: { attachElement } as unknown as AudioEngine, attachElement, hush, release }
}

function renderWith(engine: AudioEngine | null, show: ShowState) {
  const ui = (s: ShowState) => (
    <AssetResolverProvider resolver={files}>
      <VideoSoundContext value={engine}>
        <ProgramScreen battle={createEmptyBattle()} show={s} />
      </VideoSoundContext>
    </AssetResolverProvider>
  )
  const result = render(ui(show))
  return (s: ShowState) => result.rerender(ui(s))
}

afterEach(() => vi.useRealTimers())

describe('scene video sound', () => {
  it('plays through the engine, fading in and out with the scene', () => {
    const { engine, attachElement, release } = fakeEngine()
    const onAir = applyShowCommand(createEmptyShow(), {
      type: 'GO_LIVE',
      scene: videoScene('mare', true),
    })
    const update = renderWith(engine, onAir)
    const video = screen.getByTestId('background-video') as HTMLVideoElement
    expect(video.muted).toBe(false)
    expect(attachElement).toHaveBeenCalledWith(video, 3)

    act(() =>
      update(applyShowCommand(onAir, { type: 'GO_LIVE', scene: videoScene('bosco', false) })),
    )
    expect(release).toHaveBeenCalledWith(3)
  })

  it('is hushed while a map with its own sound covers the scene', () => {
    const { engine, attachElement, hush } = fakeEngine()
    const onAir = applyShowCommand(createEmptyShow(), {
      type: 'GO_LIVE',
      scene: videoScene('mare', true),
    })
    const update = renderWith(engine, onAir)
    expect(hush).not.toHaveBeenCalled()

    const base = createWorldMap('Terre note')
    const map = resolveMap(
      {
        ...base,
        ...withPicture(base, { assetId: 'terre.png', width: 2048, height: 1536 }),
        id: 'terre',
        createdAt: 0,
        updatedAt: 0,
        audio: singleTrack('viaggio'),
      },
      DEFAULT_SHOW_DEFAULTS,
      new Map([['viaggio', { durationMs: 60_000, track: DEFAULT_TRACK_INFO }]]),
    )!
    const open = applyShowCommand(onAir, { type: 'OPEN_MAP', map, view: WHOLE_MAP })
    act(() => update(open))
    expect(hush).toHaveBeenLastCalledWith(true)
    act(() => update(applyShowCommand(open, { type: 'CLOSE_MAP' })))
    expect(hush).toHaveBeenLastCalledWith(false)
    expect(attachElement).toHaveBeenCalledOnce()
  })

  it('stays muted when the scene does not ask for it, and in the Master previews', () => {
    const { engine, attachElement } = fakeEngine()
    const silent = applyShowCommand(createEmptyShow(), {
      type: 'GO_LIVE',
      scene: videoScene('mare', false),
    })
    renderWith(engine, silent)
    expect((screen.getByTestId('background-video') as HTMLVideoElement).muted).toBe(true)
    expect(attachElement).not.toHaveBeenCalled()
  })

  it('without an engine (the Master), even a video with sound is muted', () => {
    const loud = applyShowCommand(createEmptyShow(), {
      type: 'GO_LIVE',
      scene: videoScene('mare', true),
    })
    renderWith(null, loud)
    expect((screen.getByTestId('background-video') as HTMLVideoElement).muted).toBe(true)
  })
})
