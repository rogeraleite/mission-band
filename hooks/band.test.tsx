import { expect, test } from 'claude-code/testing'

import { ago } from './register'

const BAND = {
  plugin: 'mission-band',
  component: 'AbovePrompt',
  requestId: 'band',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 9 },
    view: {},
  },
} as const

const MISSION = {
  feature: 'V6-006 Cascata de configuração',
  sprint: 'v6 · S2',
  summary: 'Resolver configuração da nota por município e serviço.',
  emblem: '🧾',
  stories: [
    { id: 'S1', title: 'Regra por município', status: 'done' },
    { id: 'S2', title: 'Tela do contador', detail: 'só contador edita', status: 'doing' },
    { id: 'S3', title: 'Snapshot na nota', status: 'todo' },
  ],
}

test('a missão gravada pela ferramenta aparece na faixa, em todo surface', async ($, on) => {
  const written: { path: string; text: string }[] = []
  on('env.get', () => ({ value: '/home/r' }) as never)
  on('clock.every', () => ({ value: undefined }) as never)
  on('session.id', () => ({ value: 'abc-123' }) as never)
  on('session.root', () => ({ value: '/repo' }) as never)
  on('fs.write', (_$, e) => {
    written.push(e as unknown as { path: string; text: string })
    return { value: undefined } as never
  })
  on('tool.register', () => ({ value: { name: 'mission_update' } }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.now', () => ({ value: 1 }) as never)

  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })
  const ran = await ($.tool as unknown as { run: (i: unknown) => Promise<unknown> }).run({ tool: 'mcp__mission-band__mission_update', ...MISSION } as never)
  expect(JSON.stringify(ran)).toContain('1/3')
  expect(written[0]?.path).toBe('/home/r/.claude/mission-band/sessions/abc-123.json')
  const card = JSON.parse(written[0]?.text ?? '{}')
  expect(card.feature).toBe(MISSION.feature)
  expect(card.cwd).toBe('/repo')
  expect(card.stories.length).toBe(3)

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /V6-006/ }))?.text).toContain('V6-006')
    expect((await ui.find({ type: 'Text', text: /1\/3/ }))?.text).toContain('1/3')
    expect((await ui.find({ type: 'Text', text: /só contador edita/ }))?.text).toContain('S2')
    expect((await ui.find({ type: 'Text', text: /^Resolver configuração/ }))?.text).toBe(MISSION.summary)
    await ui.unmount()
  }
})

test('sem missão, a faixa fica vazia', async ($, on) => {
  on('state.get', () => ({ value: { value: null, version: 0 } }) as never)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'vscode' })
  expect((await ui.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await ui.unmount()
})

test('ago escreve o tempo desde a atualização', async () => {
  expect(ago(10_000)).toBe('agora')
  expect(ago(5 * 60_000)).toBe('há 5 min')
  expect(ago(2 * 3_600_000)).toBe('há 2h')
  expect(ago(3 * 86_400_000)).toBe('há 3d')
})

test('3 turnos de trabalho sem atualizar: lembrete ao modelo e aviso na faixa', async ($, on) => {
  let clock = 1
  const sent: string[][] = []
  on('tool.register', () => ({ value: { name: 'mission_update' } }) as never)
  on('clock.every', () => ({ value: undefined }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.now', () => ({ value: clock }) as never)
  on('tool.call', () => ({ result: 'ok' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  on('prompt.submit', (_$, e) => {
    sent.push([...((e as unknown as { context?: string[] }).context ?? [])])
    return { text: 'x' } as never
  })

  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })
  await ($.tool as unknown as { run: (i: unknown) => Promise<unknown> }).run({ tool: 'mcp__mission-band__mission_update', ...MISSION } as never)

  for (let i = 0; i < 3; i++) {
    await $.prompt.submit({ text: 'segue' } as never)
    await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
    await ($ as unknown as { turn: { complete: (i: unknown) => Promise<unknown> } }).turn.complete({ reason: 'answer' })
  }
  await $.prompt.submit({ text: 'segue' } as never)

  expect(sent.slice(0, 3).every(c => c.length === 0)).toBe(true)
  expect(sent[3]?.join(' ')).toContain('3 turnos')

  clock = 1 + 2 * 3_600_000
  const ui = await $.ui.mount({ ...BAND, surface: 'vscode' })
  expect((await ui.find({ type: 'Text', text: /desatualizada/ }))?.text).toContain('há 2h')
  await ui.unmount()
})

test('o título do chat vira emoji + feature depois que a missão abre', async ($, on) => {
  on('tool.register', () => ({ value: { name: 'mission_update' } }) as never)
  on('clock.every', () => ({ value: undefined }) as never)
  on('clock.now', () => ({ value: 1 }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('classic.UserPromptSubmit', () => ({}) as never)

  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })
  const before = await $.classic.UserPromptSubmit({ prompt: 'oi' } as never)
  expect((before as { sessionTitle?: string }).sessionTitle).toBeUndefined()

  await ($.tool as unknown as { run: (i: unknown) => Promise<unknown> }).run({ tool: 'mcp__mission-band__mission_update', ...MISSION } as never)
  const after = await $.classic.UserPromptSubmit({ prompt: 'segue' } as never)
  expect((after as { sessionTitle?: string }).sessionTitle).toBe('🧾 V6-006 Cascata de configuração')
})

test('o título sugerido aparece na faixa; o do usuário vence, pelo ✏️ ou por /titulo', async ($, on) => {
  on('clock.now', () => ({ value: 1 }) as never)
  on('tool.register', () => ({ value: { name: 'mission_update' } }) as never)
  on('command.register', () => ({ value: undefined }) as never)
  on('clock.every', () => ({ value: undefined }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('classic.UserPromptSubmit', () => ({}) as never)
  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })
  await ($.tool as unknown as { run: (i: unknown) => Promise<unknown> }).run({
    tool: 'mcp__mission-band__mission_update',
    ...MISSION,
    title: 'Configurando a nota por cidade',
  } as never)

  let ui = await $.ui.mount({ ...BAND, surface: 'vscode' })
  const line = (await ui.find({ type: 'Text', text: /Configurando/ }))?.text ?? ''
  expect(line).toContain('Configurando a nota por cidade')
  expect(line).toContain('V6-006 Cascata')
  await ui.press({ key: 'edit' } as never)
  await ui.unmount()

  ui = await $.ui.mount({ ...BAND, surface: 'vscode' })
  await ui.input({ key: 'title', text: 'Editando configurações via XML' })
  await ui.unmount()
  ui = await $.ui.mount({ ...BAND, surface: 'vscode' })
  expect((await ui.find({ type: 'Text', text: /XML/ }))?.text).toContain('Editando configurações via XML')
  await ui.unmount()
  const titled = await $.classic.UserPromptSubmit({ prompt: 'segue' } as never)
  expect((titled as { sessionTitle?: string }).sessionTitle).toBe('🧾 Editando configurações via XML')

  const cleared = await $.command.run({ command: 'titulo', args: '' } as never)
  expect(JSON.stringify(cleared)).toContain('sugerido')
  const term = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await term.find({ type: 'Text', text: /Configurando/ }))?.text).toContain('Configurando a nota por cidade')
  await term.unmount()
})

test('com fontes declaradas no projeto, ref e source são conferidos', async ($, on) => {
  const files: Record<string, string> = {
    '/repo/.claude/mission-band.json': JSON.stringify({ sources: ['docs/plan.md', 'docs/plans/'] }),
    '/repo/docs/plan.md': '## Cascata\nPor decisão (V6-006), a cascata entra na v6.',
    '/repo/docs/plans/a.md': 'Plano do painel V6-007.',
  }
  on('session.root', () => ({ value: '/repo' }) as never)
  on('clock.now', () => ({ value: 1 }) as never)
  on('fs.read', (_$, e) => {
    const path = (e as unknown as { path: string }).path
    if (path in files) return { value: files[path] } as never
    throw new Error(`ENOENT ${path}`)
  })
  on('fs.list', () => ({ value: [{ name: 'a.md', kind: 'file', size: 1, mtimeMs: 0, isLink: false }] }) as never)
  const run = (input: object) =>
    ($.tool as unknown as { run: (i: unknown) => Promise<unknown> }).run({ tool: 'mcp__mission-band__mission_update', ...MISSION, ...input } as never)

  expect(JSON.stringify(await run({}))).toContain('informe ref')
  expect(JSON.stringify(await run({ ref: 'V6-999' }))).toContain('não aparece')
  expect(JSON.stringify(await run({ ref: 'V6-006', source: 'docs/outro.md' }))).toContain('não está entre as fontes')
  expect(JSON.stringify(await run({ ref: 'V6-007' }))).toContain('Faixa atualizada')
  expect(JSON.stringify(await run({ ref: '—' }))).toContain('Faixa atualizada')
  expect(JSON.stringify(await run({ ref: 'V6-006', source: 'docs/plan.md#cascata' }))).toContain('Faixa atualizada')

  const ui = await $.ui.mount({ ...BAND, surface: 'vscode' })
  const line = (await ui.find({ type: 'Text', text: /V6-006/ }))?.text ?? ''
  expect(line).toContain('V6-006 Cascata')
  expect(line).toContain('📄 docs/plan.md')
  await ui.unmount()
})

test('o botão Radar abre o painel do my-merge-radar', async ($, on) => {
  const ran: string[] = []
  on('clock.now', () => ({ value: 1 }) as never)
  on('command.run', (_$, e) => {
    ran.push((e as unknown as { command: string }).command)
    return { text: 'ok' } as never
  })
  await ($.tool as unknown as { run: (i: unknown) => Promise<unknown> }).run({ tool: 'mcp__mission-band__mission_update', ...MISSION } as never)
  for (const surface of ['terminal', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    await ui.press({ key: 'radar' } as never)
    await ui.unmount()
  }
  expect(ran).toEqual(['my-merge-radar', 'my-merge-radar'])
})
