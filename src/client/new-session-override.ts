/**
 * Optional redirection of DSH's native New Session action.
 *
 * The official sidebar button, its shortcut and desktop title-bar button all
 * call `uiWorkspace.startSession()` without a workspace argument. With the
 * opt-in setting enabled, route only those no-argument calls through the
 * standalone coordinator; workspace-specific creation (workspaceId present)
 * stays native. The original method is restored on disable/dispose.
 */

/** Minimal shape of the synced, volatile boolean field DSH passes to clients. */
export interface BooleanConfigRef {
  get(): boolean
  subscribe?(listener: () => void): () => void
}

/** Client config field accepted as either a plain boolean or a synced reference. */
export type BooleanConfigValue = boolean | BooleanConfigRef | undefined

/** The config object DSH sends to client plugins. */
export interface NewSessionConfig {
  readonly replaceNewSession?: BooleanConfigValue
}

/** The narrow host workspace face whose no-argument start is redirected. */
export interface NewSessionTarget {
  startSession(workspaceId?: string, options?: unknown): void
}

/** Effects used by the override; injectable for unit tests. */
export interface NewSessionOverrideDeps {
  readonly uiWorkspace: NewSessionTarget
  readonly start: () => Promise<unknown>
  readonly onError: (error: unknown) => void
}

/** Read a synced reference or a plain boolean without trusting its shape. */
export function readBooleanSetting(value: BooleanConfigValue): boolean {
  if (typeof value === 'boolean') return value
  if (value !== null && typeof value === 'object' && typeof value.get === 'function') {
    try {
      return value.get() === true
    } catch {
      return false
    }
  }
  return false
}

/**
 * Install the no-argument startSession override while the setting is true.
 * Configuration changes and disposal are cleanly reversible.
 * @param config - client config supplied by DSH.
 * @param deps - workspace service and standalone creation effects.
 * @returns disposer restoring the previous service method.
 */
export function bindNewSessionOverride(
  config: NewSessionConfig | undefined,
  deps: NewSessionOverrideDeps,
): () => void {
  const setting = config?.replaceNewSession
  let installed = false
  let patched: NewSessionTarget['startSession'] | undefined
  let previous: NewSessionTarget['startSession'] | undefined

  const uninstall = (): void => {
    if (!installed) return
    installed = false
    if (previous !== undefined && deps.uiWorkspace.startSession === patched) {
      deps.uiWorkspace.startSession = previous
    }
    patched = undefined
    previous = undefined
  }

  const install = (): void => {
    if (installed) return
    previous = deps.uiWorkspace.startSession
    const original = previous
    const next: NewSessionTarget['startSession'] = (workspaceId, options) => {
      if (workspaceId !== undefined) {
        original.call(deps.uiWorkspace, workspaceId, options)
        return
      }
      void deps.start().catch(deps.onError)
    }
    deps.uiWorkspace.startSession = next
    patched = next
    installed = true
  }

  const sync = (): void => {
    if (readBooleanSetting(setting)) install()
    else uninstall()
  }

  let unsubscribe: (() => void) | undefined
  if (setting !== null && typeof setting === 'object' && typeof setting.subscribe === 'function') {
    try {
      unsubscribe = setting.subscribe(sync)
    } catch {
      unsubscribe = undefined
    }
  }
  sync()

  return () => {
    try {
      unsubscribe?.()
    } catch {
      // A disposed config source must not block restoring the service method.
    }
    uninstall()
  }
}
