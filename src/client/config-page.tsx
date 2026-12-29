/** Configuration pages for the standalone-session bundle and its row. */
import { useId, useState, useSyncExternalStore, type ReactElement } from 'react'
import type { Translate } from './dsh.js'

/** The fields of a DSH settings snapshot used here. */
export interface ConfigSnapshotLike {
  readonly status: 'loading' | 'ready' | 'unavailable'
  readonly value: Readonly<Record<string, unknown>> | undefined
  readonly writable: boolean
  readonly revision?: number | undefined
}

/** Full ConfigForm face exposed by ctx.configForms for bundle-level pages. */
export interface ConfigFormLike {
  getSnapshot(): ConfigSnapshotLike
  subscribe(listener: () => void): () => void
  mutate(
    ops: readonly { readonly op: 'set'; readonly path: readonly string[]; readonly value: unknown }[],
    expectedRevision?: number,
  ): Promise<boolean>
}

/** Owner-supplied form face passed to the keyed row-config slot. */
export interface ConfigPageFormLike {
  readonly state: ConfigSnapshotLike
  mutate(
    ops: readonly { readonly op: 'set'; readonly path: readonly string[]; readonly value: unknown }[],
    expectedRevision?: number,
  ): Promise<boolean>
}

/** Props supplied by the Plugins page. */
export interface StandaloneSettingsPageProps {
  readonly view?: 'summary' | 'page'
  readonly form?: ConfigPageFormLike
}

function SettingsBody({
  t,
  view,
  snapshot,
  mutate,
}: {
  readonly t: Translate
  readonly view?: 'summary' | 'page'
  readonly snapshot: ConfigSnapshotLike
  readonly mutate: (ops: readonly { op: 'set'; path: readonly string[]; value: unknown }[]) => Promise<boolean>
}): ReactElement {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hintId = useId()
  const enabled = snapshot.value?.replaceNewSession === true
  const ready = snapshot.status === 'ready'
  const writable = ready && snapshot.writable

  if (view === 'summary') return <span>{t('config.summary')}</span>
  if (!ready) {
    return (
      <div className="ss-configPage">
        <p className="ss-configStatus">
          {snapshot.status === 'unavailable'
            ? t('config.unavailable')
            : t('config.loading')}
        </p>
      </div>
    )
  }

  const change = async (next: boolean): Promise<void> => {
    if (pending || !writable) return
    setPending(true)
    setError(null)
    try {
      const ok = await mutate([
        { op: 'set', path: ['replaceNewSession'], value: next },
      ])
      if (!ok) setError(t('config.saveFailed'))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="ss-configPage">
      <div className="ss-configRow">
        <span className="ss-configText">
          <span className="ss-configLabel">{t('config.replaceNewSession')}</span>
          <span className="ss-configHint" id={hintId}>
            {t('config.replaceNewSessionHint')}
          </span>
        </span>
        <button
          type="button"
          role="switch"
          className="ss-configSwitch"
          aria-checked={enabled}
          aria-label={t('config.replaceNewSession')}
          aria-describedby={hintId}
          disabled={!writable || pending}
          onClick={() => {
            void change(!enabled)
          }}
        >
          <span className="ss-configThumb" aria-hidden="true" />
        </button>
      </div>
      {snapshot.writable ? null : (
        <p className="ss-configStatus">{t('config.readOnly')}</p>
      )}
      {error !== null ? (
        <p className="ss-configError" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/**
 * Bundle-level configuration page (`plugins.bundle.config`). DSH passes no
 * form to this slot, so read the shared ConfigForms controller directly.
 * @param t - localized copy.
 * @param form - form from ctx.configForms for namespace `standalone-session`.
 */
export function createStandaloneBundleSettingsPage(
  t: Translate,
  form: ConfigFormLike,
) {
  return function StandaloneBundleSettingsPage(
    props: { readonly view?: 'summary' | 'page' },
  ): ReactElement {
    const snapshot = useSyncExternalStore(
      form.subscribe.bind(form),
      form.getSnapshot.bind(form),
      form.getSnapshot.bind(form),
    )
    return (
      <SettingsBody
        t={t}
        view={props.view}
        snapshot={snapshot}
        mutate={(ops) => form.mutate(ops, snapshot.revision)}
      />
    )
  }
}

/**
 * Row-level configuration page (`plugins.row.config`), whose owner passes
 * the current ConfigPageForm with a snapshot and mutate operation.
 * @param t - localized copy.
 */
export function createStandaloneSettingsPage(t: Translate) {
  return function StandaloneRowSettingsPage(
    props: StandaloneSettingsPageProps,
  ): ReactElement {
    const form = props.form
    if (form === undefined) {
      return (
        <div className="ss-configPage">
          <p className="ss-configStatus">{t('config.loading')}</p>
        </div>
      )
    }
    return (
      <SettingsBody
        t={t}
        view={props.view}
        snapshot={form.state}
        mutate={(ops) => form.mutate(ops, form.state.revision)}
      />
    )
  }
}
