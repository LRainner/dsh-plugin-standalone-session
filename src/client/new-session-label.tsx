/**
 * Change the visible label of DSH's official New Session button when the
 * optional replacement setting is enabled. The sidebar exposes that button
 * as an HOC slot, so the label changes without replacing the button or its
 * click semantics; the service override in new-session-override handles the
 * actual New Session behavior.
 */
import {
  cloneElement,
  isValidElement,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from 'react'
import type { Translate } from './dsh.js'
import { readBooleanSetting, type BooleanConfigValue } from './new-session-override.js'

interface LabelProps {
  readonly children?: ReactNode
}

/** Recursively replace matching label strings while keeping the element tree. */
export function replaceLabels(
  node: ReactNode,
  replacements: ReadonlyMap<string, string>,
): ReactNode {
  if (typeof node === 'string') return replacements.get(node) ?? node
  if (Array.isArray(node)) return node.map((child) => replaceLabels(child, replacements))
  if (!isValidElement(node)) return node
  const props = node.props as Record<string, unknown>
  let changed = false
  const next: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(props)) {
    if (key === 'children') {
      const replaced = replaceLabels(value as ReactNode, replacements)
      if (replaced !== value) changed = true
      next[key] = replaced
    } else if (
      (key === 'label' || key === 'aria-label' || key === 'title') &&
      typeof value === 'string' &&
      replacements.has(value)
    ) {
      next[key] = replacements.get(value)
      changed = true
    }
  }
  return changed
    ? cloneElement(node as ReactElement<Record<string, unknown>>, next)
    : node
}

/** Create the HOC layer for the official sidebar New Session button. */
export function createNewSessionLabel(
  t: Translate,
  sidebarT: Translate,
  setting: BooleanConfigValue,
): (props: LabelProps) => ReactElement {
  const subscribe = (listener: () => void): (() => void) => {
    if (setting !== null && typeof setting === 'object' && typeof setting.subscribe === 'function') {
      try {
        return setting.subscribe(listener)
      } catch {
        return () => undefined
      }
    }
    return () => undefined
  }
  const getSnapshot = () => readBooleanSetting(setting)

  return function NewSessionLabel({ children }: LabelProps): ReactElement {
    const enabled = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
    if (!enabled) return <>{children}</>
    const replacements = new Map<string, string>([
      [sidebarT('session.new'), t('entry.newLabel')],
      [sidebarT('session.new.label'), t('entry.newLabel')],
    ])
    return <>{replaceLabels(children, replacements)}</>
  }
}
