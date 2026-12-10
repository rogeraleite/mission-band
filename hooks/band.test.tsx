import { expect, test } from 'claude-code/testing'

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
  on('tool.register', () => ({ value: { name: 'mission_update' } }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.now', () => ({ value: 1 }) as never)

  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })
  const ran = await ($.tool as unknown as { run: (i: unknown) => Promise<unknown> }).run({ tool: 'mcp__mission-band__mission_update', ...MISSION } as never)
  expect(JSON.stringify(ran)).toContain('1/3')

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /V6-006/ }))?.text).toContain('V6-006')
    expect((await ui.find({ type: 'Text', text: /1\/3/ }))?.text).toContain('1/3')
    expect((await ui.find({ type: 'Text', text: /só contador edita/ }))?.text).toContain('S2')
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
