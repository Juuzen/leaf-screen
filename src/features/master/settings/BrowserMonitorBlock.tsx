import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  browserMonitors,
  monitorAccess,
  readScreens,
  type MonitorAccess,
} from '@/app/platform/browserMonitors'
import { Button } from '@/shared/ui/Button'

import { LibraryBlock } from '../assets/LibraryPage'
import { MonitorPicker } from '../shell/DesktopControls'

/**
 * The monitor of the player screen, in the browser: it must first be allowed to see the
 * monitors. Nothing where the browser can't tell them apart.
 */
export function BrowserMonitorBlock() {
  const { t } = useTranslation()
  const [access, setAccess] = useState<MonitorAccess>('unsupported')

  useEffect(() => {
    let active = true
    void monitorAccess().then((state) => active && setAccess(state))
    return () => {
      active = false
    }
  }, [])

  if (access === 'unsupported') return null
  return (
    <LibraryBlock title={t('settings.display')} hint={t('settings.displayHintBrowser')}>
      {access === 'granted' && <MonitorPicker source={browserMonitors} />}
      {access === 'prompt' && (
        <Button
          className="self-start"
          onClick={() => void readScreens().then(monitorAccess).then(setAccess)}
        >
          {t('settings.allowMonitors')}
        </Button>
      )}
      {access === 'denied' && <p className="text-sm text-soft">{t('settings.monitorsDenied')}</p>}
    </LibraryBlock>
  )
}
