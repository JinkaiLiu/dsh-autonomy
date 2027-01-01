import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import AgentRegistry, { agentEvents, type Agent } from '@deepseek-ai/dsh-agent'
import CommandRuntime, { CommandId } from '@deepseek-ai/dsh-commands'
import { createUserMessage, type CallId } from '@deepseek-ai/dsh-llm'
import * as sessionApi from '@deepseek-ai/dsh-session'
import { SessionId, type Session, type SessionEvent, type UserMessage } from '@deepseek-ai/dsh-session'
import { createScope } from '@deepseek-ai/dsh-scope'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import SessionProjections from '@deepseek-ai/dsh-session-projection'
import ToolRuntime, { defineTool } from '@deepseek-ai/dsh-tools'
import apply, {
  DEFAULT_CHAT_GUIDANCE,
  DEFAULT_DENY_MESSAGE,
  foldAutonomyMode,
  type Config,
} from '../src/index.ts'

const CONFIG: Config = {
  defaultMode: 'agent',
  chatGuidance: DEFAULT_CHAT_GUIDANCE,
  denyMessage: DEFAULT_DENY_MESSAGE,
}

const autonomyFibers = new WeakMap<Context, { dispose: () => Promise<void> }>()
const registryTools = 'setRoot' in ToolRuntime.prototype
const batchTools = registryTools || 'setExecutor' in ToolRuntime.prototype

async function mountToolTransport(ctx: Context, mode: 'native' | 'ptc') {
  const kind = registryTools ? 'registry' : 'executor'
  await ctx.plugin(await import(`@deepseek-ai/dsh-tool-${kind}-${mode}`))
}

async function installTools(ctx: Context, mode: 'native' | 'ptc' = 'native') {
  await ctx.plugin(ToolRuntime, batchTools ? {} : { mode })
  if (batchTools) await mountToolTransport(ctx, mode)
}

// DSH 0.2.3-alpha.4 moved the concrete store and in-memory data out of dsh-session.
const splitSessionStore = !('Session' in sessionApi)
const needsSessionData = SessionProjections.inject?.includes('sessionData')

async function installSessionStore(ctx: Context) {
  if (needsSessionData) {
    // DSH 0.3 drives projection state through sessionData, even for in-memory logs.
    const dataPackage = '@deepseek-ai/dsh-session-data'
    const { SessionDataService } = await import(dataPackage)
    await ctx.plugin(SessionDataService)
  }
  const name = '@deepseek-ai/dsh-session-store'
  await ctx.plugin(splitSessionStore ? (await import(name)).default : sessionApi.default)
}

async function createSession(ctx: Context, id: string, seed?: readonly SessionEvent[]): Promise<Session> {
  const sessionId = SessionId(id)
  let session: Session
  if (splitSessionStore) {
    const name = '@deepseek-ai/dsh-session-data'
    const { ArraySessionData } = await import(name)
    const log = sessionApi.checkSessionLog(sessionId, undefined, seed, undefined, 'snapshot')
    const data = needsSessionData ? new ArraySessionData(log, ctx.sessionData) : new ArraySessionData(log)
    session = ctx.sessions.prepare(data, { mode: seed ? 'restore' : 'create' })
  } else {
    session = sessionApi.Session.create(sessionId, seed)
  }
  ctx.sessions.enter(session)
  ctx.sessions.announce(session)
  return session
}

function eventsOf(session: Session): readonly SessionEvent[] {
  const compatible = session as Session & {
    readonly events?: readonly SessionEvent[]
    snapshotEvents?: () => readonly SessionEvent[]
  }
  return compatible.snapshotEvents?.() ?? compatible.events ?? []
}

function callId(value: string): CallId {
  return value as CallId
}

async function setup(config: Partial<Config> | null = CONFIG): Promise<Context> {
  const ctx = new Context()
  await installSessionStore(ctx)
  // Newer DSH loads SystemPrompt only after the projection registry is available.
  await ctx.plugin(SessionProjections)
  await ctx.plugin(SystemPrompt)
  await installTools(ctx)
  await ctx.plugin(AgentRegistry)
  await ctx.plugin(CommandRuntime)
  // Cordis 4.3.1 的预发布版等待后返回插件实例，卸载要保留原始句柄。
  const autonomyFiber = config === null ? ctx.plugin(apply) : ctx.plugin(apply, config)
  await autonomyFiber
  autonomyFibers.set(ctx, autonomyFiber)
  ctx.tools.register(defineTool({
    name: 'probe',
    description: 'A test tool.',
    parameters: {},
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    execute: async () => 'ran probe',
  }))
  return ctx
}

async function createAgent(
  ctx: Context,
  id: string,
  seed?: readonly SessionEvent[],
  parent?: object,
): Promise<Agent> {
  const session = await createSession(ctx, id, seed)
  const agent = {
    id: SessionId(id),
    session,
    options: {},
    status: 'idle',
    inject(message: UserMessage) {
      session.append('user/message', message, { surfaceOp: 'append' })
    },
  } as unknown as Agent
  let scoped!: Context
  await ctx.plugin(Object.assign((inner: Context) => {
    scoped = createScope(inner, agent, { parent }).ctx
  }, { inject: ['tools'] }))
  ;(agent as Agent & { ctx: Context }).ctx = scoped
  ctx.agents.enter(agent)
  ctx.agents.announce(agent)
  return agent
}

async function executeCommand(ctx: Context, agent: Agent, line: string) {
  const execute = ctx.commands.execute as unknown as (...args: unknown[]) =>
    ReturnType<typeof ctx.commands.execute>
  const signal = new AbortController().signal
  const args = execute.length >= 4
    ? [agent, line, [], signal]
    : [agent, line, signal]
  return Reflect.apply(execute, ctx.commands, args)
}

async function command(ctx: Context, agent: Agent, mode: 'chat' | 'agent') {
  return executeCommand(ctx, agent, `/autonomy ${mode}`)
}

async function boundary(ctx: Context, agent: Agent): Promise<void> {
  const message = createUserMessage({
    content: [{ type: 'text', text: 'boundary probe' }],
    source: { kind: 'user' },
  })
  await agentEvents(ctx, agent).waterfall(
    'agent/pre-step',
    { messages: [message], turn: 1, step: 1, signal: new AbortController().signal },
    () => Promise.resolve({ kind: 'enter' as const, messages: [message] }),
  )
}

async function assembly(ctx: Context, agent: Agent) {
  return ctx.systemPrompt.assemble({ agent, scope: agent })
}

async function executeTool(ctx: Context, agent: Agent, name: string, args = {}, toolSet?: unknown) {
  if (batchTools) {
    const batch = await ctx.tools.execute({
      calls: [{ type: 'tool-call', id: callId(`call-${eventsOf(agent.session).length}`), name, arguments: JSON.stringify(args) }],
      agent,
      ...(registryTools ? { toolStep: toolSet } : { toolSet }),
      signal: new AbortController().signal,
    })
    return batch.results[0].result
  }
  return ctx.tools.execute({
    callId: callId(`call-${eventsOf(agent.session).length}`),
    name,
    arguments: args,
    agent,
    signal: new AbortController().signal,
  })
}

async function executeProbe(ctx: Context, agent: Agent) {
  return executeTool(ctx, agent, 'probe')
}

describe('foldAutonomyMode', () => {
  it('uses the fallback and commits only successfully completed commands', async () => {
    const ctx = new Context()
    await installSessionStore(ctx)
    const session = await createSession(ctx, 'fold')
    expect(foldAutonomyMode(eventsOf(session))).toBe('agent')
    expect(foldAutonomyMode(eventsOf(session), 'chat')).toBe('chat')
    session.append('command/run', {
      commandId: CommandId('fold-unpaired'), name: 'autonomy', args: ' chat', source: { kind: 'user' },
    })
    expect(foldAutonomyMode(eventsOf(session))).toBe('agent')
    session.append('command/done', {
      commandId: CommandId('fold-unpaired'), kind: 'error', text: 'failed',
    })
    expect(foldAutonomyMode(eventsOf(session))).toBe('agent')
    session.append('command/run', {
      commandId: CommandId('fold-chat'), name: 'autonomy', args: ' CHAT ', source: { kind: 'user' },
    })
    session.append('command/done', { commandId: CommandId('fold-chat'), kind: 'success' })
    session.append('command/run', {
      commandId: CommandId('fold-invalid'), name: 'autonomy', args: ' turbo', source: { kind: 'user' },
    })
    session.append('command/done', { commandId: CommandId('fold-invalid'), kind: 'success' })
    expect(foldAutonomyMode(eventsOf(session))).toBe('chat')
  })
})

describe('Chat and Agent behavior', () => {
  it('publishes only committed modes and restores the Web projection on replay', async () => {
    const ctx = await setup()
    const agent = await createAgent(ctx, 'projection')
    const view = () => ctx.sessionProjections.snapshot(agent.session).values.autonomy
    expect(view()).toEqual({ mode: 'agent' })
    await command(ctx, agent, 'chat')
    expect(view()).toEqual({ mode: 'chat' })

    const commandId = CommandId('failed-projection-switch')
    agent.session.append('command/run', {
      commandId, name: 'autonomy', args: 'agent', source: { kind: 'user' },
    })
    expect(view()).toEqual({ mode: 'chat' })
    agent.session.append('command/done', { commandId, kind: 'error', text: 'failed' })
    expect(view()).toEqual({ mode: 'chat' })

    const restored = await createAgent(ctx, 'projection-replay', eventsOf(agent.session))
    expect(ctx.sessionProjections.snapshot(restored.session).values.autonomy).toEqual({ mode: 'chat' })
    await command(ctx, agent, 'agent')
    expect(view()).toEqual({ mode: 'agent' })
    expect(ctx.sessionProjections.snapshot(restored.session).values.autonomy).toEqual({ mode: 'chat' })
  })

  it('starts with safe defaults when the profile omits config entirely', async () => {
    const ctx = await setup(null)
    const agent = await createAgent(ctx, 'zero-config')
    expect((await assembly(ctx, agent)).tools.map(tool => tool.name)).toEqual(['probe'])
    expect((await executeProbe(ctx, agent)).isError).toBe(false)
  })

  it('answers without tools when neither web tool is available', async () => {
    const ctx = await setup()
    const agent = await createAgent(ctx, 'chat')

    const switched = await command(ctx, agent, 'chat')
    expect(switched?.result.kind).toBe('success')
    expect(foldAutonomyMode(eventsOf(agent.session))).toBe('chat')

    const request = await assembly(ctx, agent)
    expect(request.tools).toEqual([])
    expect(request.sections.some(section => section.text.includes('Chat mode'))).toBe(true)

    const result = await executeProbe(ctx, agent)
    expect(result.isError).toBe(true)
    expect(result.content).toEqual([{ type: 'text', text: `Error: ${DEFAULT_DENY_MESSAGE}` }])
  })

  it('records a silent success for repeated selections, including after reload', async () => {
    const ctx = await setup()
    const agent = await createAgent(ctx, 'markers')
    const first = await command(ctx, agent, 'chat')
    expect(first?.result).toMatchObject({ kind: 'success', text: expect.any(String) })
    const restored = await createAgent(ctx, 'markers-restored', eventsOf(agent.session))
    expect((await command(ctx, restored, 'chat'))?.result.text).toBeUndefined()
    expect((await command(ctx, restored, 'agent'))?.result.text).toBeTruthy()
    expect(foldAutonomyMode(eventsOf(restored.session))).toBe('agent')
  })

  it.skipIf(!registryTools)('preserves web tools inherited from the Standard preset', async () => {
    const ctx = await setup()
    const preset = {}
    await ctx.plugin(Object.assign((inner: Context) => {
      const owner = createScope(inner, preset).ctx
      for (const name of ['web_fetch', 'read']) {
        owner.tools.register(defineTool({
          name, description: 'Preset tool', parameters: {},
          output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
          execute: async () => 'ok',
        }))
      }
    }, { inject: ['tools'] }))
    const agent = await createAgent(ctx, 'preset-web', undefined, preset)
    expect(ctx.tools.get('web_fetch')).toBeUndefined()
    expect(ctx.tools.get('web_fetch', agent)).toBeDefined()
    await command(ctx, agent, 'chat')
    await boundary(ctx, agent)
    expect((await assembly(ctx, agent)).tools.map(t => t.name)).toEqual(['web_fetch'])
    expect((await executeTool(ctx, agent, 'web_fetch')).isError).toBe(false)
    expect((await executeTool(ctx, agent, 'read')).isError).toBe(true)
    await command(ctx, agent, 'agent')
    expect((await executeTool(ctx, agent, 'read')).isError).toBe(false)
  })

  it('keeps only web tools in Chat, including preset-local tools, and restores Agent', async () => {
    const ctx = await setup()
    const agent = await createAgent(ctx, 'web-chat')
    const calls: string[] = []
    const register = (owner: Context, name: string) => owner.tools.register(defineTool({
      name, description: 'Test tool', parameters: {},
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      execute: async () => { calls.push(name); return 'ok' },
    }))
    register(ctx, 'web_search')
    register(agent.ctx, 'web_fetch')
    const blocked = ['read_file', 'apply_patch', 'shell', 'web_search_extra']
    for (const name of blocked) register(agent.ctx, name)
    const original = await assembly(ctx, agent)
    await command(ctx, agent, 'chat')
    const web = ['web_fetch', 'web_search']
    expect((await assembly(ctx, agent)).tools.map(tool => tool.name).sort()).toEqual(web)
    for (const name of web) expect((await executeTool(ctx, agent, name)).isError).toBe(false)
    for (const name of blocked) expect((await executeTool(ctx, agent, name)).isError).toBe(true)
    expect(calls).toEqual(web)
    await command(ctx, agent, 'agent')
    expect((await assembly(ctx, agent)).tools).toEqual(original.tools)
    expect((await executeTool(ctx, agent, 'shell')).isError).toBe(false)
  })

  it('tracks late web tools without bypassing a host restriction or another guard', async () => {
    const ctx = await setup({ ...CONFIG, defaultMode: 'chat' })
    const agent = await createAgent(ctx, 'web-late')
    const register = (name: string) => ctx.tools.register(defineTool({
      name, description: 'Test tool', parameters: {},
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      execute: async () => 'ok',
    }))
    const removeFetch = register('web_fetch')
    await boundary(ctx, agent)
    expect((await assembly(ctx, agent)).tools.map(t => t.name)).toEqual(['web_fetch'])
    register('web_search')
    const restore = agent.ctx.tools.restrict({ deny: ['web_search'] })
    await boundary(ctx, agent)
    expect((await assembly(ctx, agent)).tools.map(t => t.name)).toEqual(['web_fetch'])
    expect((await executeTool(ctx, agent, 'web_search')).isError).toBe(true)
    removeFetch()
    restore()
    await boundary(ctx, agent)
    expect((await assembly(ctx, agent)).tools.map(t => t.name)).toEqual(['web_search'])
    agent.ctx.tools.guard(({ name }) => name === 'web_search' ? 'Host policy' : undefined)
    expect((await executeTool(ctx, agent, 'web_search')).isError).toBe(true)
  })

  it('restores the original tool surface and execution in Agent mode', async () => {
    const ctx = await setup()
    const agent = await createAgent(ctx, 'restore')
    await command(ctx, agent, 'chat')
    await command(ctx, agent, 'agent')

    const request = await assembly(ctx, agent)
    expect(request.tools.map(tool => tool.name)).toEqual(['probe'])
    expect(request.sections.find(section => section.name === 'autonomy:chat')?.text).toBe('')

    const result = await executeProbe(ctx, agent)
    expect(result.isError).toBe(false)
    expect(result.content).toEqual([{ type: 'text', text: 'ran probe' }])
  })

  it('keeps mode selection and tool policy isolated between sessions', async () => {
    const ctx = await setup()
    const chatAgent = await createAgent(ctx, 'isolated-chat')
    const agentAgent = await createAgent(ctx, 'isolated-agent')

    await command(ctx, chatAgent, 'chat')

    expect(foldAutonomyMode(eventsOf(chatAgent.session))).toBe('chat')
    expect(foldAutonomyMode(eventsOf(agentAgent.session))).toBe('agent')
    expect((await assembly(ctx, chatAgent)).tools).toEqual([])
    expect((await assembly(ctx, agentAgent)).tools.map(tool => tool.name)).toEqual(['probe'])
    expect((await executeProbe(ctx, chatAgent)).isError).toBe(true)
    expect((await executeProbe(ctx, agentAgent)).isError).toBe(false)

    await command(ctx, agentAgent, 'chat')
    await command(ctx, chatAgent, 'agent')

    expect((await assembly(ctx, chatAgent)).tools.map(tool => tool.name)).toEqual(['probe'])
    expect((await assembly(ctx, agentAgent)).tools).toEqual([])
    expect((await executeProbe(ctx, chatAgent)).isError).toBe(false)
    expect((await executeProbe(ctx, agentAgent)).isError).toBe(true)
  })

  it('recovers the selected mode from a replayed session log', async () => {
    const originalCtx = await setup()
    const originalAgent = await createAgent(originalCtx, 'before-restart')
    await command(originalCtx, originalAgent, 'chat')

    const restoredCtx = await setup()
    const restoredAgent = await createAgent(
      restoredCtx,
      'after-restart',
      eventsOf(originalAgent.session),
    )

    expect(foldAutonomyMode(eventsOf(restoredAgent.session))).toBe('chat')
    expect((await assembly(restoredCtx, restoredAgent)).tools).toEqual([])
    expect((await executeProbe(restoredCtx, restoredAgent)).isError).toBe(true)
  })

  it('enforces and durably records an in-turn Chat selection immediately', async () => {
    const ctx = await setup()
    const agent = await createAgent(ctx, 'pending')
    agent.session.append('turn/start', { turn: 1 })

    await command(ctx, agent, 'chat')
    expect(foldAutonomyMode(eventsOf(agent.session))).toBe('chat')

    // The runtime selection already protects calls from an in-flight response.
    expect((await executeProbe(ctx, agent)).isError).toBe(true)
    expect((await assembly(ctx, agent)).tools).toEqual([])

    await boundary(ctx, agent)
    expect(foldAutonomyMode(eventsOf(agent.session))).toBe('chat')
  })

  it('lets an already-running tool settle while blocking later calls', async () => {
    const ctx = await setup()
    let markStarted!: () => void
    let finishTool!: (value: string) => void
    const started = new Promise<void>((resolve) => { markStarted = resolve })
    const result = new Promise<string>((resolve) => { finishTool = resolve })
    ctx.tools.register(defineTool({
      name: 'slow-probe',
      description: 'A test tool that remains active until released.',
      parameters: {},
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      execute: async () => {
        markStarted()
        return result
      },
    }))
    const agent = await createAgent(ctx, 'already-running')

    const running = executeTool(ctx, agent, 'slow-probe')
    await started

    await command(ctx, agent, 'chat')
    finishTool('slow probe finished')

    await expect(running).resolves.toMatchObject({
      isError: false,
      content: [{ type: 'text', text: 'slow probe finished' }],
    })
    await expect(executeProbe(ctx, agent)).resolves.toMatchObject({ isError: true })
  })

  it('does not change mode when the command input is invalid', async () => {
    const ctx = await setup()
    const agent = await createAgent(ctx, 'invalid')
    const result = await executeCommand(ctx, agent, '/autonomy turbo')
    expect(result?.result.kind).toBe('error')
    expect(foldAutonomyMode(eventsOf(agent.session))).toBe('agent')
    expect((await executeProbe(ctx, agent)).isError).toBe(false)
  })

  it('removes agent-scoped restrictions and guards when the plugin unloads', async () => {
    const ctx = await setup()
    const agent = await createAgent(ctx, 'unload')
    await command(ctx, agent, 'chat')
    expect((await executeProbe(ctx, agent)).isError).toBe(true)

    await autonomyFibers.get(ctx)!.dispose()

    expect((await assembly(ctx, agent)).tools.map(tool => tool.name)).toEqual(['probe'])
    expect((await executeProbe(ctx, agent)).isError).toBe(false)
  })

  it('hides scope-local and independently provided schemas without changing other sessions', async () => {
    const ctx = await setup()
    const agent = await createAgent(ctx, 'local-tools')
    const other = await createAgent(ctx, 'other-tools')
    let calls = 0
    agent.ctx.tools.register(defineTool({
      name: 'local-probe', description: 'A scope-local tool.', parameters: {},
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      execute: async () => { calls++; return 'local result' },
    }))
    ctx.systemPrompt.tools(() => ({ schemas: [{
      name: 'provider-probe', description: 'An independent schema provider.',
      parameters: { type: 'object', properties: {} },
    }] }))
    const original = await assembly(ctx, agent)
    expect(original.tools.map(tool => tool.name)).toContain('local-probe')
    expect(original.tools.map(tool => tool.name)).toContain('provider-probe')
    await command(ctx, agent, 'chat')
    expect((await assembly(ctx, agent)).tools).toEqual([])
    expect((await ctx.systemPrompt.assemble({ scope: agent })).tools).toEqual([])
    expect((await assembly(ctx, other)).tools.map(tool => tool.name)).toContain('probe')
    expect((await executeTool(ctx, agent, 'local-probe')).isError).toBe(true)
    expect(calls).toBe(0)
    await command(ctx, agent, 'agent')
    expect((await assembly(ctx, agent)).tools).toEqual(original.tools)
    expect((await executeTool(ctx, agent, 'local-probe')).isError).toBe(false)
    expect(calls).toBe(1)
  })

  it('keeps later assembly wrappers intact on unload and supports reloading', async () => {
    const ctx = await setup()
    const agent = await createAgent(ctx, 'reload')
    const previous = ctx.systemPrompt.assemble
    const later = async function (context) {
      return { ...await previous.call(this, context), variables: { marker: 'preserved' } }
    }
    Object.defineProperty(ctx.systemPrompt, 'assemble', { configurable: true, writable: true, value: later })
    await command(ctx, agent, 'chat')
    expect((await assembly(ctx, agent)).tools).toEqual([])
    await autonomyFibers.get(ctx)!.dispose()
    expect(Object.getOwnPropertyDescriptor(ctx.systemPrompt, 'assemble')?.value).toBe(later)
    expect((await assembly(ctx, agent)).tools.map(tool => tool.name)).toEqual(['probe'])
    const reloaded = ctx.plugin(apply, CONFIG)
    await reloaded
    expect((await assembly(ctx, agent)).tools).toEqual([])
    expect((await assembly(ctx, agent)).variables.marker).toBe('preserved')
    await reloaded.dispose()
    expect((await assembly(ctx, agent)).tools.map(tool => tool.name)).toEqual(['probe'])
  })

  it.skipIf(!batchTools)('preserves step admission and blocks calls admitted before switching to Chat', async () => {
    const ctx = await setup()
    const agent = await createAgent(ctx, 'admission')
    const unregister = agent.ctx.tools.register(defineTool({
      name: 'conditional', description: 'A conditionally admitted tool.', parameters: {},
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      execute: async () => 'conditional result',
    }), { when: () => true })
    // Legacy batches resolve a disposable tool set. Registry batches capture entries for a model step.
    const pipeline = '@deepseek-ai/dsh-tools/pipeline'
    const admitted = registryTools
      ? (await import(pipeline)).ToolStep.capture(ctx.tools, agent)
      : await ctx.tools.resolve({ agent, modelSelection: { provider: 'test', model: 'test' }, signal: new AbortController().signal })
    const request = () => ctx.systemPrompt.assemble({
      agent, scope: agent, ...(registryTools ? { toolStep: admitted } : { toolSet: admitted }),
    })
    expect((await request()).tools.map(tool => tool.name)).toContain('conditional')
    await command(ctx, agent, 'chat')
    expect((await request()).tools).toEqual([])
    expect((await executeTool(ctx, agent, 'conditional', {}, admitted)).isError).toBe(true)
    await command(ctx, agent, 'agent')
    expect((await executeTool(ctx, agent, 'conditional', {}, admitted)).isError).toBe(false)
    if (registryTools) {
      unregister()
      const nextStep = (await import(pipeline)).ToolStep.capture(ctx.tools, agent)
      expect(nextStep.declarations.map(tool => tool.name)).not.toContain('conditional')
    } else {
      admitted.dispose()
      expect((await request()).tools).toEqual([])
    }
    expect((await executeTool(ctx, agent, 'conditional', {}, admitted)).isError).toBe(true)
  })

  it.skipIf(!batchTools)('hides and guards the real PTC transport and restores its executor', async () => {
    const ctx = await setup()
    const agent = await createAgent(ctx, 'ptc')
    let runs = 0
    ctx.provide('workingDirectory', { ensure: async () => '/tmp' })
    ctx.provide('ptcRuntime', {
      language: 'typescript', programFormat: 'function-body',
      resolve: request => ({ ...request, cwd: '/tmp', timeoutMs: 1000 }),
      // Older executors read value/logs; newer ones read output blocks.
    run: async () => {
      runs++
      return { value: 'ptc result', logs: [], output: [{ type: 'text' as const, text: 'ptc result' }] }
    },
      release: async () => {},
    })
    await mountToolTransport(agent.ctx, 'ptc')
    const request = await assembly(ctx, agent)
    expect(request.tools.map(tool => tool.name)).toEqual(['run_code'])
    expect(request.sections.some(section => section.name === 'tools:ptc-only')).toBe(true)
    await command(ctx, agent, 'chat')
    const chat = await assembly(ctx, agent)
    expect(chat.tools).toEqual([])
    expect(chat.sections.some(section => ['tools:sdk', 'tools:ptc-only'].includes(section.name))).toBe(false)
    const args = { code: 'return "ptc result"', description: 'Return a test result' }
    expect((await executeTool(ctx, agent, 'run_code', args)).isError).toBe(true)
    expect(runs).toBe(0)
    await command(ctx, agent, 'agent')
    expect((await assembly(ctx, agent)).tools).toEqual(request.tools)
    const restored = await executeTool(ctx, agent, 'run_code', args)
    expect(restored.isError, JSON.stringify(restored)).toBe(false)
    expect(runs).toBe(1)
  })

  it('can default new sessions to Chat mode without writing synthetic events', async () => {
    const ctx = await setup({ ...CONFIG, defaultMode: 'chat' })
    const agent = await createAgent(ctx, 'default-chat')
    expect(eventsOf(agent.session)).toHaveLength(0)
    expect((await assembly(ctx, agent)).tools).toEqual([])
    expect((await executeProbe(ctx, agent)).isError).toBe(true)
  })

  it('instruments agents that already exist when the plugin loads', async () => {
    const ctx = new Context()
    await installSessionStore(ctx)
    await ctx.plugin(SessionProjections)
    await ctx.plugin(SystemPrompt)
    await installTools(ctx)
    await ctx.plugin(AgentRegistry)
    await ctx.plugin(CommandRuntime)
    ctx.tools.register(defineTool({
      name: 'probe',
      description: 'A test tool.',
      parameters: {},
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      execute: async () => 'ran probe',
    }))
    const agent = await createAgent(ctx, 'existing-agent')

    await ctx.plugin(apply, { ...CONFIG, defaultMode: 'chat' })

    expect((await assembly(ctx, agent)).tools).toEqual([])
    expect((await executeProbe(ctx, agent)).isError).toBe(true)
  })
})
