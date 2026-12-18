import { describe, expect, it } from 'vitest'
import {
  apply,
  AutonomyToggle,
  ModeMarker,
  type AutonomyClientContext,
  type AutonomyToggleInjected,
  type AutonomyToggleProps,
} from '../src/client/index.tsx'

type SessionId = string

describe('Web client registration', () => {
  it('hides both buttons only in native Chat and follows preset changes', () => {
    let preset: string | null | undefined
    const render = () => AutonomyToggle({
      useProjection: ((key: string) => key === 'autonomy' ? { mode: 'chat' } : preset) as AutonomyToggleProps['useProjection'],
      setMode: async () => null,
    })
    expect(render()).not.toBeNull() // Hosts without presets
    preset = null // Imported session with no selection yet
    expect(render()).not.toBeNull()
    preset = 'chat'
    expect(render()).toBeNull()
    preset = 'standard'
    expect(render()).not.toBeNull()
  })

  it('mounts above the composer and dispatches the session command', async () => {
    let slotName: string | undefined
    let registration: {
      name: string
      id: string
      order: number
      inject: (sessionId: SessionId) => AutonomyToggleInjected
    } | undefined
    const executed: Array<{ sessionId: SessionId; line: string }> = []

    const ctx = {
      slots: {
        inject(name: string, mount: () => unknown) {
          slotName = name
          return mount()
        },
        register(options: typeof registration, _component: unknown) {
          registration = options
          return () => {}
        },
      },
      sessions: {
        binding(sessionId: SessionId) {
          return {
            session: {
              async command(line: string) {
                executed.push({ sessionId, line })
                return { ok: true as const, value: { matched: true } }
              },
            },
          }
        },
      },
    } as unknown as AutonomyClientContext

    apply(ctx)

    expect(slotName).toBe('conversation.input.dock')
    expect(registration).toMatchObject({
      name: 'conversation.input.dock',
      id: 'autonomy',
      order: 100,
    })

    const sessionId = 'client-test-session' as SessionId
    await expect(registration?.inject(sessionId).setMode('chat')).resolves.toBeNull()
    expect(executed).toEqual([{ sessionId, line: '/autonomy chat' }])
  })

  it('returns actionable messages for session, transport, and admission failures', async () => {
    let registration: {
      name: string
      id: string
      order: number
      inject: (sessionId: SessionId) => AutonomyToggleInjected
    } | undefined
    const responses = [
      {
        ok: false as const,
        error: { message: 'relay unavailable', code: 'REMOTE_UNAVAILABLE' },
      },
      { ok: true as const, value: { matched: false } },
    ]
    let available = true

    const ctx = {
      slots: {
        inject(_name: string, mount: () => unknown) {
          return mount()
        },
        register(options: typeof registration, _component: unknown) {
          registration = options
          return () => {}
        },
      },
      sessions: {
        binding(_sessionId: SessionId) {
          if (!available) return undefined
          return {
            session: {
              async command(_line: string) {
                return responses.shift()
              },
            },
          }
        },
      },
    } as unknown as AutonomyClientContext

    apply(ctx)

    const controls = registration?.inject('client-errors' as SessionId)
    await expect(controls?.setMode('chat')).resolves.toBe(
      'relay unavailable (REMOTE_UNAVAILABLE)',
    )
    await expect(controls?.setMode('agent')).resolves.toBe('unknown command: /autonomy')
    available = false
    await expect(controls?.setMode('chat')).resolves.toBe('session unavailable')
  })
})

describe('mode history', () => {
  it('registers a command renderer only for autonomy', () => {
    const seen: string[] = []
    apply({ slots: {
      inject(name, mount) { if (name === 'conversation.chat.commandview') mount() },
      register(options, component) {
        expect(component).toBe(ModeMarker)
        seen.push(options.key)
      },
    } } as AutonomyClientContext)
    expect(seen).toEqual(['autonomy'])
  })

  it('renders the recorded destination for both modes and keeps the command detail', () => {
    for (const mode of ['chat', 'agent']) {
      const row = ModeMarker({ node: { args: ' ' + mode.toUpperCase(), outcome: { kind: 'success', text: 'detail' } } })
      expect(row?.props).toMatchObject({ role: 'separator', 'data-autonomy-marker': mode, title: 'detail' })
    }
  })

  it('never marks pending, failed, malformed or repeated selections', () => {
    expect(ModeMarker({ node: { args: 'chat', outcome: null } })).toBeNull()
    expect(ModeMarker({ node: { args: 'agent', outcome: { kind: 'success' } } })).toBeNull()
    const failed = ModeMarker({ node: { args: 'chat', outcome: { kind: 'error', text: 'denied' } } })
    expect(failed?.props).toMatchObject({ role: 'status', children: 'denied' })
    const unknown = ModeMarker({ node: { args: null, outcome: { kind: 'success', text: 'detail' } } })
    expect(unknown?.props.children).toBe('detail')
  })
})
