import { useId, type ReactNode } from 'react'

import { panelId, tabId } from '@/shared/ui/tabIds'
import { TabList } from '@/shared/ui/TabList'

/**
 * The editor's parts, one at a time. The others stay mounted, only hidden: an upload under way
 * or an open row is still there on the way back.
 */
export function EditorTabs<K extends string>({
  label,
  tabs: all,
  value,
  onChange,
}: {
  label: string
  tabs: readonly { key: K; label: string; content: ReactNode; hidden?: boolean }[]
  value: K
  onChange: (key: K) => void
}) {
  const id = useId()
  const tabs = all.filter((tab) => !tab.hidden)
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <TabList id={id} label={label} tabs={tabs} value={value} onChange={onChange} />
      {tabs.map((tab) => (
        <div
          key={tab.key}
          role="tabpanel"
          id={panelId(id, tab.key)}
          aria-labelledby={tabId(id, tab.key)}
          hidden={tab.key !== value}
          className="@container"
        >
          <div className="flex flex-col gap-8">{tab.content}</div>
        </div>
      ))}
    </div>
  )
}
