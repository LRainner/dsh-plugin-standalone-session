/**
 * Browser half of `dsh-plugin-standalone-session`: a dedicated sidebar/panel
 * area, a direct creation action, a command contribution, native-row badges
 * and the composer adapter that makes a workspace-free session usable.
 *
 * Composition is additive: every registration lands in an existing DSH list
 * seat or keyed panel. The native New Session action, workspace browser,
 * picker, session menus and chat surface are not replaced.
 */
import type { ClientContext } from './dsh.js'
import { patchComposer } from './adapters.js'
import {
  StandaloneIcon,
  createHeroBadge,
  createLauncherEntryIcon,
  createManageFooterAction,
  createRowHover,
  createRowLeading,
  createStandaloneLauncher,
} from './components.js'
import { createStandalonePanel } from './panel.js'
import { createStandaloneToast } from './toast.js'
import { messageOf, openManagementPanel, startStandalone } from './actions.js'
import { NS, en, zh } from './locales.js'
import { showNotice } from './notice.js'
import { NEW_PANEL_ID, PANEL_ID } from './panels.js'
import { insertStyles } from './styles.js'
import {
  createStandaloneBundleSettingsPage,
  createStandaloneSettingsPage,
  type ConfigFormLike,
} from './config-page.js'
import { createNewSessionLabel } from './new-session-label.js'
import {
  bindNewSessionOverride,
  type NewSessionConfig,
} from './new-session-override.js'

export { NEW_PANEL_ID, PANEL_ID } from './panels.js'

/** Services this client plugin requires. */
export const inject = [
  'slots',
  'locale',
  'sessions',
  'workspaces',
  'uiWorkspace',
  'commandUi',
  'layout',
  'remote',
]

/**
 * Register the browser half.
 * @param ctx - Cordis client root context.
 */
export function apply(ctx: ClientContext, config?: NewSessionConfig): void {
  const boundT = ctx.locale.bind(NS)

  // Optional, default-off: route DSH's native New Session entry points to the
  // shared standalone coordinator. Workspace-specific creation stays native.
  ctx.effect(
    () => {
      try {
        return bindNewSessionOverride(config, {
          uiWorkspace: ctx.uiWorkspace,
          start: () => startStandalone(ctx, boundT),
          onError: (error: unknown) => {
            showNotice(
              'error',
              boundT('toast.createFailed', { message: messageOf(error) }),
            )
          },
        })
      } catch (error) {
        console.warn(
          '[standalone-session] could not install the New Session override; keeping native behaviour',
          error,
        )
        return () => undefined
      }
    },
    'standalone-session: replace native New Session',
  )

  ctx.effect(
    () => ctx.locale.register(NS, { zh, en }),
    'standalone-session: dictionaries',
  )

  // The official sidebar New Session label is rendered through this HOC
  // slot. Relabel it live when the opt-in replacement is enabled.
  const sidebarT = ctx.locale.bind('sidebar') as unknown as typeof boundT
  ctx.slots.inject('sidebar.session.action', () =>
    ctx.slots.register(
      {
        name: 'sidebar.session.action',
        id: 'standalone-session-replaced-label',
        locale: NS,
      },
      createNewSessionLabel(boundT, sidebarT, config?.replaceNewSession),
    ),
  )

  // DSH renders bundle configuration through plugins.bundle.config; the host
  // Config schema alone does not create a visible field.
  const configForms = (
    ctx as unknown as {
      get?: (name: string) => unknown
    }
  ).get?.('configForms') as
    | { get(entryId: string): ConfigFormLike }
    | undefined
  if (configForms !== undefined) {
    const configForm = configForms.get('standalone-session')
    ctx.slots.inject('plugins.bundle.config', () =>
      ctx.slots.register(
        {
          name: 'plugins.bundle.config',
          key: 'dsh-plugin-standalone-session',
          locale: NS,
        },
        createStandaloneBundleSettingsPage(boundT, configForm),
      ),
    )
  }

  // Also expose the same setting when the Plugins page opens the row itself.
  ctx.slots.inject('plugins.row.config', () =>
    ctx.slots.register(
      {
        name: 'plugins.row.config',
        key: 'dsh-plugin-standalone-session#standalone-session',
        locale: NS,
      },
      createStandaloneSettingsPage(boundT),
    ),
  )

  ctx.effect(() => insertStyles(), 'standalone-session: styles')

  // A standalone session has no Workspace, so the native composer starts
  // inert. This adapter clears only that gate for sessions whose durable cwd
  // carries the standalone marker.
  ctx.slots.inject('conversation.composer.bar', () => patchComposer(ctx, boundT))

  // Two keyed main panels: the launcher creates and opens a session; the
  // manager lists existing sessions. The sidebar row points at the launcher.
  ctx.slots.inject('main', () =>
    ctx.slots.register(
      { name: 'main', key: NEW_PANEL_ID, locale: NS },
      createStandaloneLauncher(ctx),
    ),
  )
  ctx.slots.inject('main', () =>
    ctx.slots.register(
      { name: 'main', key: PANEL_ID, locale: NS },
      createStandalonePanel(ctx),
    ),
  )
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      {
        name: 'sidebar.panellist',
        id: NEW_PANEL_ID,
        order: 20,
        locale: NS,
        label: () => boundT('entry.label'),
      },
      createLauncherEntryIcon(),
    ),
  )

  // The footer is the management entry; the launcher row is the create entry.
  ctx.slots.inject('sidebar.footer.action', () =>
    ctx.slots.register(
      {
        name: 'sidebar.footer.action',
        id: 'standalone-session-manage',
        order: 20,
        locale: NS,
      },
      createManageFooterAction(ctx),
    ),
  )

  // Badges on the native Ungrouped row and its hover card. These are additive
  // decorations; the native row remains fully native.
  ctx.slots.inject('conversation.hero.options', () =>
    ctx.slots.register(
      {
        name: 'conversation.hero.options',
        id: 'standalone-session-badge',
        order: 100,
        locale: NS,
      },
      createHeroBadge(ctx),
    ),
  )
  ctx.slots.inject('sidebar.session.row.leading', () =>
    ctx.slots.register(
      {
        name: 'sidebar.session.row.leading',
        id: 'standalone-session-mark',
        order: 100,
        locale: NS,
      },
      createRowLeading(ctx),
    ),
  )
  ctx.slots.inject('sidebar.session.row.hover', () =>
    ctx.slots.register(
      {
        name: 'sidebar.session.row.hover',
        id: 'standalone-session-hover',
        order: 100,
        locale: NS,
      },
      createRowHover(ctx),
    ),
  )

  // Creation errors can happen on the New Session page, where no session can
  // host a native notice.
  ctx.slots.inject('shell.overlay', () =>
    ctx.slots.register(
      {
        name: 'shell.overlay',
        id: 'standalone-session-toast',
        order: 1000,
      },
      createStandaloneToast(ctx),
    ),
  )

  // Command-menu contributions: explicit create and the management panel.
  ctx.effect(
    () =>
      ctx.commandUi.register({
        name: 'standalone-new',
        label: () => boundT('command.label'),
        description: () => boundT('command.description'),
        icon: StandaloneIcon,
        available: () => true,
        ui: {
          kind: 'action',
          run: () => {
            void startStandalone(ctx, boundT).catch((error: unknown) => {
              showNotice(
                'error',
                boundT('toast.createFailed', { message: messageOf(error) }),
              )
            })
          },
        },
      }),
    'standalone-session: new command',
  )
  ctx.effect(
    () =>
      ctx.commandUi.register({
        name: 'standalone-manage',
        label: () => boundT('command.manageLabel'),
        description: () => boundT('command.manageDescription'),
        icon: StandaloneIcon,
        available: () => true,
        ui: {
          kind: 'action',
          run: () => openManagementPanel(ctx, boundT),
        },
      }),
    'standalone-session: manage command',
  )
}
