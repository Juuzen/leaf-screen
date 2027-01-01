import { ExternalLink } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { FABULA_LICENSE_URL, ISSUES_URL, REPOSITORY_URL } from '@/app/platform/desktop'

import { ComponentLicenses } from './ComponentLicenses'
import { CREDITS, type Credit } from './credits'
import poweredBy from './powered-by-fabula-ultima.png'

/** One subject of the page: its name (and a picture) on the left, what there is to say on the right. */
function ColophonRow({
  title,
  aside,
  children,
}: {
  title: string
  aside?: ReactNode
  children: ReactNode
}) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className="grid gap-x-8 gap-y-4 border-t border-line pt-8 @3xl:grid-cols-[14rem_minmax(0,1fr)] @3xl:items-baseline"
    >
      <div className="flex flex-col items-start gap-4">
        <h3
          id={id}
          className="font-heading text-lg font-semibold tracking-wide text-balance text-ink"
        >
          {title}
        </h3>
        {aside}
      </div>
      <div className="flex min-w-0 flex-col gap-6 text-sm text-soft">{children}</div>
    </section>
  )
}

function ProjectLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      title={href}
      target="_blank"
      rel="noreferrer"
      className="control relief inline-flex h-10 items-center gap-2 bg-raised px-4 text-sm font-medium text-ink ring-1 ring-stroke hover:bg-hover focus-visible:outline-muted"
    >
      {label}
      <ExternalLink className="h-4 w-4 text-muted" aria-hidden="true" />
    </a>
  )
}

function CreditList({ label, credits }: { label: string; credits: readonly Credit[] }) {
  return (
    <ul aria-label={label} className="grid gap-x-8 gap-y-2 @3xl:grid-cols-2">
      {credits.map(({ name, license }) => (
        <li key={name} className="flex items-baseline justify-between gap-3">
          <span className="text-ink-soft">{name}</span>
          <span className="shrink-0 text-muted">{license}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * What the app is, and what it is made of. It carries the notices that the Fabula Ultima
 * Third-Party Tabletop License requires (section 6).
 */
export function AboutPage() {
  const { t } = useTranslation()
  const id = useId()
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="mx-auto flex w-full max-w-5xl flex-col gap-8 pb-12"
    >
      <h2
        id={`${id}-title`}
        className="font-heading text-3xl font-bold tracking-wide text-ink-strong"
      >
        {t('master.nav.about')}
      </h2>

      <section aria-labelledby={`${id}-app`} className="flex flex-col gap-5 pb-2">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h3
              id={`${id}-app`}
              className="font-display text-2xl font-bold tracking-wide text-ink-strong"
            >
              {t('app.title')}
            </h3>
            <span className="text-sm text-muted tabular-nums">
              {t('about.version', { version: APP_VERSION })}
            </span>
          </div>
          <p className="max-w-[65ch] text-base text-soft">{t('about.description')}</p>
          <p className="text-sm text-muted">{t('about.author')}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ProjectLink href={REPOSITORY_URL} label={t('about.project')} />
          <ProjectLink href={ISSUES_URL} label={t('about.report')} />
        </div>
      </section>

      <ColophonRow
        title={t('license.title')}
        aside={
          // Always on white: the logo is transparent and its letters are dark.
          <div className="rounded-xl bg-white p-4 ring-1 ring-line">
            <img
              src={poweredBy}
              alt="Powered by Fabula Ultima"
              width={276}
              height={295}
              className="h-auto w-40"
            />
          </div>
        }
      >
        <div className="flex max-w-[65ch] flex-col gap-3">
          <p>{t('license.notice')}</p>
          <p>{t('license.requires')}</p>
          <p>
            {t('license.read')}{' '}
            <a
              href={FABULA_LICENSE_URL}
              target="_blank"
              rel="noreferrer"
              className="break-all text-accent-ink underline underline-offset-4"
            >
              {FABULA_LICENSE_URL}
            </a>
          </p>
        </div>
      </ColophonRow>

      <ColophonRow title={t('about.ai')}>
        <p className="max-w-[65ch]">{t('license.ai')}</p>
      </ColophonRow>

      <ColophonRow title={t('about.assets')}>
        {(['fonts', 'effects', 'icons'] as const).map((group) => (
          <div key={group} className="flex flex-col gap-2">
            <h4 className="font-semibold text-ink">{t(`about.groups.${group}`)}</h4>
            <CreditList label={t(`about.groups.${group}`)} credits={CREDITS[group]} />
            {group === 'effects' && <p className="text-muted">{t('about.effectsNote')}</p>}
          </div>
        ))}
        <p className="max-w-[65ch]">{t('about.own')}</p>
      </ColophonRow>

      <ColophonRow title={t('about.libraries')}>
        <CreditList label={t('about.libraries')} credits={CREDITS.libraries} />
        <ComponentLicenses />
      </ColophonRow>
    </section>
  )
}
