import { Eye, EyeOff, FlipHorizontal2, Layers, Move } from 'lucide-react'
import { useId, type MouseEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import type { LayoutKey, Side } from '@/domain'

import type { LayoutSprite } from './previewBattle'

/** Someone who can be hidden from the preview: listed all the same, to bring them back. */
export type LayoutMember = { key: LayoutKey; name: string; hidden: boolean }

function Badge({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span title={label} className="inline-flex items-center gap-0.5 text-muted">
      {children}
      <span className="sr-only">{label}</span>
    </span>
  )
}

function VisibilityButton({
  name,
  hidden,
  onToggle,
}: {
  name: string
  hidden: boolean
  onToggle: () => void
}) {
  const { t } = useTranslation()
  const Icon = hidden ? EyeOff : Eye
  return (
    <button
      type="button"
      aria-label={t(hidden ? 'scenes.layout.list.show' : 'scenes.layout.list.hide', { name })}
      title={t('scenes.layout.list.hideHint')}
      onClick={onToggle}
      className="inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-md text-soft transition-colors hover:bg-raised hover:text-ink-strong focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  )
}

type ListProps = {
  sprites: readonly LayoutSprite[]
  selection: ReadonlySet<LayoutKey>
  onSelect: (key: LayoutKey, additive: boolean) => void
  /** The whole party, when its members can be hidden. */
  members?: readonly LayoutMember[]
  onToggleMember?: (key: LayoutKey) => void
}

function SideList({
  side,
  sprites,
  selection,
  onSelect,
  members,
  onToggleMember,
}: ListProps & { side: Side }) {
  const { t } = useTranslation()
  const id = useId()
  const spriteOf = new Map(sprites.map((s) => [s.key, s.combatant]))
  const rows =
    members ?? sprites.map((s) => ({ key: s.key, name: s.combatant.name, hidden: false }))
  if (rows.length === 0) return null
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3 id={id} className="px-1 text-xs font-medium tracking-wide text-muted uppercase">
        {t(side === 'enemy' ? 'scenes.layout.list.enemies' : 'scenes.layout.list.party')}
      </h3>
      <ul className="flex flex-col gap-1">
        {rows.map(({ key, name, hidden }) => {
          const on = selection.has(key)
          const combatant = spriteOf.get(key)
          return (
            <li key={key} className="flex items-center gap-1">
              <button
                type="button"
                aria-pressed={on}
                disabled={hidden}
                onClick={(e: MouseEvent) => onSelect(key, e.shiftKey || e.ctrlKey || e.metaKey)}
                className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus disabled:opacity-50 ${
                  on ? 'bg-command/20 ring-1 ring-accent/60' : 'enabled:hover:bg-raised/70'
                }`}
              >
                <span className="min-w-0 flex-1 truncate font-display font-semibold tracking-wide text-ink">
                  {name}
                </span>
                {combatant?.placement && (
                  <Badge label={t('scenes.layout.badges.custom')}>
                    <Move className="h-3.5 w-3.5" aria-hidden="true" />
                  </Badge>
                )}
                {combatant?.flipSprite && (
                  <Badge label={t('scenes.layout.badges.flipped')}>
                    <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Badge>
                )}
                {combatant && combatant.depth !== null && (
                  <Badge label={t('scenes.layout.badges.depth', { n: combatant.depth })}>
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span aria-hidden="true" className="text-xs tabular-nums">
                      {combatant.depth > 0 ? `+${combatant.depth}` : combatant.depth}
                    </span>
                  </Badge>
                )}
              </button>
              {members && (
                <VisibilityButton
                  name={name}
                  hidden={hidden}
                  onToggle={() => onToggleMember?.(key)}
                />
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Every sprite of the scene, enemies then party: select from here as well as on the stage. */
export function EntityList({ sprites, selection, onSelect, members, onToggleMember }: ListProps) {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('scenes.layout.list.label')} className="flex flex-col gap-5">
      {(['enemy', 'ally'] as const).map((side) => (
        <SideList
          key={side}
          side={side}
          sprites={sprites.filter((s) => s.side === side)}
          selection={selection}
          onSelect={onSelect}
          members={side === 'ally' ? members : undefined}
          onToggleMember={onToggleMember}
        />
      ))}
    </nav>
  )
}
