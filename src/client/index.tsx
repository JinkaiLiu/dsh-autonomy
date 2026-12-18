import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { AutonomyMode, AutonomyProjection } from '../types.ts'
import type {} from '../client-types.ts'

export const inject = ['slots', 'sessions']

export interface AutonomyToggleInjected {
  setMode: (mode: AutonomyMode) => Promise<string | null>
}

type SessionId = string

type CommandResult =
  | { ok: true; value: { matched: boolean } }
  | { ok: false; error: { message: string; code: string } }

/** Minimal client surface shared by the rc runtime and alpha Session Controller. */
export interface AutonomyClientContext {
  slots: {
    inject: (name: 'conversation.input.dock' | 'conversation.chat.commandview', mount: () => unknown) => unknown
    register(
      options: {
        name: 'conversation.input.dock'
        id: string
        order: number
        label?: string
        inject: (sessionId: SessionId) => AutonomyToggleInjected
      },
      component: typeof AutonomyToggle,
    ): unknown
    register(options: {
      name: 'conversation.chat.commandview'
      key: 'autonomy'
      id: string
    }, component: typeof ModeMarker): unknown
  }
  sessions: {
    binding: (sessionId: SessionId) => {
      session: { command: (line: string) => Promise<CommandResult> }
    } | undefined
  }
}

/** Stable slot surface shared by the legacy runtime and current Session Controller. */
export interface AutonomyToggleProps extends AutonomyToggleInjected {
  useProjection: {
    (key: 'autonomy'): AutonomyProjection | undefined
    (key: 'agentPreset'): string | null | undefined
  }
}

const styles: Record<string, CSSProperties> = {
  dock: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    width: '100%',
    minWidth: 0,
    padding: '0 4px',
    boxSizing: 'border-box',
  },
  root: {
    display: 'inline-flex',
    alignItems: 'center',
    height: 26,
    padding: 2,
    boxSizing: 'border-box',
    border: '1px solid var(--dsw-alias-border-l2-darkmode-thin)',
    borderRadius: 999,
    background: 'var(--dsw-alias-bg-layer-1)',
    flex: 'none',
  },
  button: {
    minWidth: 48,
    height: 20,
    padding: '0 9px',
    border: 0,
    borderRadius: 999,
    background: 'transparent',
    color: 'var(--dsw-alias-label-secondary)',
    font: 'inherit',
    fontSize: 12,
    fontWeight: 500,
    lineHeight: '20px',
    cursor: 'pointer',
    transition: 'background-color 120ms ease, color 120ms ease, opacity 120ms ease',
  },
  active: {
    background: 'var(--dsw-alias-interactive-bg-active)',
    color: 'var(--dsw-alias-label-primary)',
    fontWeight: 600,
  },
  pending: {
    opacity: 0.62,
    cursor: 'wait',
  },
  error: {
    marginLeft: 6,
    color: 'var(--dsw-alias-state-error-primary)',
    fontSize: 11,
  },
}

/** DSH's native Chat preset cannot switch to workspace tools mid-session. */
export function AutonomyToggle({ useProjection, setMode }: AutonomyToggleProps) {
  const projection = useProjection('autonomy')
  const preset = useProjection('agentPreset')
  if (projection === undefined || preset === 'chat') return null
  return <ModeSwitch selected={projection.mode} setMode={setMode} />
}

function ModeSwitch({ selected, setMode }: AutonomyToggleInjected & { selected: AutonomyMode }) {
  const [submitting, setSubmitting] = useState<AutonomyMode | null>(null)
  const [error, setError] = useState<string | null>(null)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  const choose = (mode: AutonomyMode): void => {
    if (mode === selected || submitting !== null) return
    setSubmitting(mode)
    setError(null)
    void setMode(mode).then((failure) => {
      if (!alive.current) return
      setSubmitting(null)
      setError(failure)
    }, (reason: unknown) => {
      if (!alive.current) return
      setSubmitting(null)
      setError(reason instanceof Error ? reason.message : String(reason))
    })
  }

  return (
    <div style={styles.dock} data-autonomy-toggle="">
      <span
        style={styles.root}
        role="group"
        aria-label="Autonomy mode"
        aria-busy={submitting !== null}
      >
        {(['chat', 'agent'] as const).map(mode => {
          const active = selected === mode
          return (
            <button
              key={mode}
              type="button"
              style={{
                ...styles.button,
                ...(active ? styles.active : {}),
                ...(submitting !== null ? styles.pending : {}),
              }}
              aria-pressed={active}
              title={mode === 'chat'
                ? 'Chat: allow web search and link reading when available. Block other new tool calls. Use Stop to cancel ongoing work.'
                : 'Agent: use the tools allowed by this DSH preset and its permissions.'}
              disabled={submitting !== null}
              onClick={() => { choose(mode) }}
            >
              {mode === 'chat' ? 'Chat' : 'Agent'}
            </button>
          )
        })}
      </span>
      {error !== null && (
        <span style={styles.error} role="status" title={error}>switch failed</span>
      )}
    </div>
  )
}

interface ModeCommand {
  args: string | null
  outcome: { kind: 'success' | 'error'; text?: string } | null
}

const rule: CSSProperties = {
  flex: 1,
  maxWidth: 96,
  borderTop: '1px solid var(--dsw-alias-border-l2-darkmode-thin, currentColor)',
}

/** Replace only /autonomy rows. Use the recorded selection, never today's
 * projection: each marker must stay put when the user switches again. */
export function ModeMarker({ node }: { node: ModeCommand }) {
  const { outcome } = node
  if (!outcome) return null
  if (outcome.kind === 'error') return <span style={styles.error} role="status">{outcome.text}</span>
  // No-op selections have no text. Earlier versions recorded the target
  // but not the previous mode, so only label the destination.
  if (!outcome.text) return null
  const mode = node.args?.trim().toLowerCase()
  if (mode !== 'chat' && mode !== 'agent') return <span>{outcome.text}</span>
  const label = mode === 'chat' ? 'Chat' : 'Agent'
  return (
    <div
      data-autonomy-marker={mode}
      role="separator"
      aria-label={label}
      title={outcome.text}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        gap: 12, padding: '6px 0', fontSize: 12, lineHeight: '18px',
        color: 'var(--dsw-alias-label-secondary, inherit)',
      }}
    >
      <span style={rule} />
      <span>→ {label}</span>
      <span style={rule} />
    </div>
  )
}

/** Register the toggle on its own right-aligned row above the composer card. */
export function apply(ctx: AutonomyClientContext): void {
  // The host mounts this keyed slot only on clients with command rows.
  ctx.slots.inject('conversation.chat.commandview', () => ctx.slots.register({
    name: 'conversation.chat.commandview',
    key: 'autonomy',
    id: 'autonomy-history',
  }, ModeMarker))
  const sessions = ctx.sessions
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock',
    id: 'autonomy',
    order: 100,
    label: 'Autonomy',
    inject: (sessionId: SessionId): AutonomyToggleInjected => ({
      setMode: async (mode) => {
        const session = sessions.binding(sessionId)?.session
        if (session === undefined) return 'session unavailable'
        const result = await session.command(`/autonomy ${mode}`)
        if (!result.ok) return `${result.error.message} (${result.error.code})`
        if (!result.value.matched) return 'unknown command: /autonomy'
        return null
      },
    }),
  }, AutonomyToggle))
}
