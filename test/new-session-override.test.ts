import { describe, expect, it, vi } from 'vitest'
import {
  bindNewSessionOverride,
  readBooleanSetting,
  type BooleanConfigRef,
} from '../src/client/new-session-override.js'

function workspace() {
  const startSession = vi.fn()
  const target = { startSession }
  return { target, startSession }
}

describe('native new-session override', () => {
  it('keeps native behaviour when the setting is missing or false', () => {
    const { target, startSession } = workspace()
    const original = target.startSession
    const start = vi.fn(async () => 'session-1')
    const dispose = bindNewSessionOverride({ replaceNewSession: false }, {
      uiWorkspace: target,
      start,
      onError: vi.fn(),
    })

    expect(target.startSession).toBe(original)
    target.startSession()
    expect(startSession).toHaveBeenCalledTimes(1)
    expect(start).not.toHaveBeenCalled()
    dispose()
    expect(target.startSession).toBe(original)
  })

  it('routes only no-argument calls and restores the native method on dispose', async () => {
    const { target, startSession } = workspace()
    const original = target.startSession
    const start = vi.fn(async () => 'session-1')
    const dispose = bindNewSessionOverride({ replaceNewSession: true }, {
      uiWorkspace: target,
      start,
      onError: vi.fn(),
    })

    target.startSession()
    target.startSession('workspace-1', { clearPreviousDraft: false })
    expect(start).toHaveBeenCalledTimes(1)
    expect(startSession).toHaveBeenCalledWith('workspace-1', { clearPreviousDraft: false })
    await Promise.resolve()
    dispose()
    expect(target.startSession).toBe(original)
    target.startSession()
    expect(startSession).toHaveBeenCalledTimes(2)
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('reports a rejected standalone creation instead of swallowing it', async () => {
    const { target } = workspace()
    const failure = new Error('host refused')
    const onError = vi.fn()
    bindNewSessionOverride({ replaceNewSession: true }, {
      uiWorkspace: target,
      start: async () => {
        throw failure
      },
      onError,
    })
    target.startSession()
    await Promise.resolve()
    await Promise.resolve()
    expect(onError).toHaveBeenCalledWith(failure)
  })

  it('tracks a volatile synced setting and unsubscribes on dispose', () => {
    const { target, startSession } = workspace()
    let enabled = false
    let listener: (() => void) | undefined
    const unsubscribe = vi.fn()
    const setting: BooleanConfigRef = {
      get: () => enabled,
      subscribe: (next) => {
        listener = next
        return unsubscribe
      },
    }
    const start = vi.fn(async () => 'session-1')
    const dispose = bindNewSessionOverride({ replaceNewSession: setting }, {
      uiWorkspace: target,
      start,
      onError: vi.fn(),
    })

    target.startSession()
    expect(start).not.toHaveBeenCalled()
    expect(startSession).toHaveBeenCalledTimes(1)

    enabled = true
    listener?.()
    target.startSession()
    expect(start).toHaveBeenCalledTimes(1)
    expect(startSession).toHaveBeenCalledTimes(1)

    enabled = false
    listener?.()
    target.startSession()
    expect(startSession).toHaveBeenCalledTimes(2)
    dispose()
    expect(unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('reads plain and referenced booleans safely', () => {
    expect(readBooleanSetting(true)).toBe(true)
    expect(readBooleanSetting(false)).toBe(false)
    expect(readBooleanSetting(undefined)).toBe(false)
    expect(readBooleanSetting({ get: () => true })).toBe(true)
    expect(readBooleanSetting({ get: () => { throw new Error('gone') } })).toBe(false)
  })
})
