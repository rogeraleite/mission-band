import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Mission, Story, StoryStatus } from '../types'

const TOOL = 'mission_update'
const mission = atom({ plugin: 'mission-band', key: 'mission' } as const, null, { shape: 'mission-2' })
// Turnos de trabalho (com ferramentas) desde a última atualização da faixa.
const staleTurns = atom({ plugin: 'mission-band', key: 'staleTurns' } as const, 0)
// Só serve para redesenhar a faixa e manter o "há X min" em dia.
const tick = atom({ plugin: 'mission-band', key: 'tick' } as const, 0)

const STALE_AFTER = 3
const MINUTE = 60_000

const POLICY = [
  'Faixa da missão (mission-band): este chat tem uma faixa acima do prompt que resume a missão para o usuário, que mantém muitos chats abertos.',
  `Ao começar trabalho com várias etapas, chame mcp__mission-band__mission_update com feature, sprint, resumo curto e as stories.`,
  'Atualize-a sempre que uma story entrar, sair, começar, terminar ou travar, e no fim de cada entrega. Não chame em conversas sem trabalho de várias etapas.',
].join(' ')

// Cartão público da missão, lido por outros plugins (ex.: my-merge-radar) para mostrar
// todos os chats juntos: ~/.claude/mission-band/sessions/<sessionId>.json.
export async function publish($: EngineInterface): Promise<void> {
  const m = await read($, mission)
  if (m === null) return
  const home = await $.env.get('HOME')
  if (!home) return
  const sessionId = await $.session.id()
  const card = {
    schema: 1,
    sessionId,
    cwd: await $.session.root(),
    feature: m.feature,
    sprint: m.sprint,
    summary: m.summary,
    emblem: m.emblem,
    stories: m.stories,
    updatedAt: new Date(m.updatedAt).toISOString(),
    staleTurns: await read($, staleTurns),
  }
  await $.fs.write(`${home}/.claude/mission-band/sessions/${sessionId}.json`, JSON.stringify(card, null, 2))
}

export function ago(ms: number): string {
  const min = Math.floor(Math.max(0, ms) / MINUTE)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h}h`
  return `há ${Math.floor(h / 24)}d`
}

const STATUSES: readonly StoryStatus[] = ['todo', 'doing', 'done', 'blocked']
const LABEL: Record<StoryStatus, string> = { todo: 'a fazer', doing: 'em andamento', done: 'feito', blocked: 'bloqueado' }
const GLYPH: Record<StoryStatus, string> = { todo: '□', doing: '◧', done: '■', blocked: '▨' }
const COLOR: Record<StoryStatus, string> = { todo: 'inactive', doing: 'warning', done: 'success', blocked: 'error' }

const DESCRIPTION = [
  'Atualiza a faixa da missão deste chat (acima do prompt): feature, sprint, resumo, emblema e a lista de stories.',
  'Chame no início de um trabalho com várias etapas e sempre que uma story entrar, sair, começar, terminar ou travar.',
  'Envie sempre a lista completa de stories: a que não vier sai da faixa.',
  'Stories são entregas verificáveis; não marque done o que não foi verificado. Não invente sprint/ID: use o do plano ou "—".',
].join(' ')

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['feature', 'sprint', 'summary', 'stories'],
  properties: {
    feature: { type: 'string', description: 'Nome curto da feature/missão, ex.: "V6-006 Cascata de configuração".' },
    sprint: { type: 'string', description: 'Sprint ou marco, ex.: "v6 · S2"; "—" se não houver.' },
    summary: { type: 'string', description: 'Uma ou duas frases (até ~240 caracteres) que deixem o contexto claro para quem volta ao chat: o problema, o que está sendo feito agora e o que falta.' },
    emblem: { type: 'string', description: 'Um emoji que simboliza a feature.' },
    stories: {
      type: 'array',
      maxItems: 30,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'title', 'status'],
        properties: {
          id: { type: 'string' },
          title: { type: 'string', description: 'Entrega em poucas palavras.' },
          detail: { type: 'string', description: 'Opcional: o que precisa estar pronto.' },
          status: { type: 'string', enum: STATUSES },
        },
      },
    },
  },
} as const

const text = (value: unknown, max: number, fallback = ''): string =>
  typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, max) : fallback

function parse(input: Record<string, unknown>, now: number): Mission | string {
  const feature = text(input.feature, 80)
  if (feature === '') return 'feature é obrigatório'
  if (!Array.isArray(input.stories)) return 'stories deve ser uma lista'

  const stories: Story[] = []
  for (const raw of input.stories.slice(0, 30)) {
    const one = (raw ?? {}) as Record<string, unknown>
    const status = STATUSES.find(s => s === one.status)
    const id = text(one.id, 24)
    const title = text(one.title, 100)
    if (status === undefined || id === '' || title === '') return `story inválida: ${JSON.stringify(raw)}`
    const detail = text(one.detail, 200)
    stories.push(detail === '' ? { id, title, status } : { id, title, detail, status })
  }

  return {
    feature,
    sprint: text(input.sprint, 40, '—'),
    summary: text(input.summary, 300),
    emblem: text(input.emblem, 8, '🧭'),
    stories,
    updatedAt: now,
  }
}

export const register: Register = on => {
  let worked = false

  on('session.start', async ($, e, next) => {
    $.clock.every(MINUTE, async () => {
      if ((await read($, mission)) !== null) await update($, tick, n => n + 1)
    })
    await $.tool.register({
      name: TOOL,
      title: 'Missão do chat',
      description: DESCRIPTION,
      inputSchema: SCHEMA,
      isDeferred: false,
      isConcurrencySafe: true,
    })

    return next(e)
  })

  on('tool.run', { tool: 'mcp__mission-band__mission_update' }, async ($, e) => {
    const parsed = parse(e as unknown as Record<string, unknown>, await $.clock.now())
    if (typeof parsed === 'string') return { deny: parsed }
    try {
      await update($, mission, () => parsed)
      await update($, staleTurns, () => 0)
      await publish($).catch(() => undefined)
    } catch (error) {
      return { deny: `não consegui gravar a missão: ${String(error)}` }
    }
    const done = parsed.stories.filter(s => s.status === 'done').length

    return { result: `Faixa atualizada: ${done}/${parsed.stories.length} feitas.` }
  })

  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)

    return { sections: [...composed.sections, { id: 'mission-band:policy', text: POLICY, scope: 'session' as const }] }
  })

  on('tool.call', ($, e, next) => {
    if (e.tool !== 'mcp__mission-band__mission_update') worked = true

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (worked) {
      worked = false
      await update($, staleTurns, n => n + 1).catch(() => undefined)
      await publish($).catch(() => undefined)
    }

    return next(e)
  })

  // Título do chat: emoji + feature, para a lista de conversas dizer do que se trata.
  on('classic.UserPromptSubmit', async ($, e, next) => {
    const answered = await next(e)
    const m = await read($, mission)

    return m === null ? answered : { ...answered, sessionTitle: `${m.emblem} ${m.feature}` }
  })

  // Lembrete ao modelo, invisível para Roger: a cada 3 turnos de trabalho sem atualizar a faixa.
  on('prompt.submit', async ($, e, next) => {
    worked = false
    const turns = await read($, staleTurns)
    if (turns < STALE_AFTER || turns % STALE_AFTER !== 0) return next(e)
    const m = await read($, mission)
    const nudge =
      m === null
        ? `mission-band: houve ${turns} turnos de trabalho e a faixa da missão não foi aberta; se for trabalho de várias etapas, chame mission_update.`
        : `mission-band: a faixa da missão está há ${turns} turnos de trabalho sem atualização; se alguma story mudou, chame mission_update.`

    return next({ ...e, context: [...(e.context ?? []), nudge] })
  })

  // Linha 1: emblema, feature, sprint e idade. Linha 2: o resumo inteiro, quebrando em até 3 linhas.
  // Linha 3: progresso, quadradinhos e a story atual. A story sob o mouse aparece embaixo.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const m = await read($, mission)
    if (m === null || e.props.hasSurvey) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    await read($, tick)
    const age = ago((await $.clock.now()) - m.updatedAt)
    const isStale = (await read($, staleTurns)) >= STALE_AFTER
    const done = m.stories.filter(s => s.status === 'done').length
    const now = m.stories.find(s => s.status === 'blocked') ?? m.stories.find(s => s.status === 'doing')

    return (
      <Box key="mission" flexDirection="column">
        <Text wrap="truncate-end">
          {m.emblem} <Text bold>{m.feature}</Text>
          <Text dimColor> · {m.sprint} · </Text>
          {isStale ? <Text color="warning">⚠ desatualizada, {age}</Text> : <Text dimColor>{age}</Text>}
        </Text>
        {m.summary !== '' && (
          <Text wrap="wrap" maxLines={3}>
            {m.summary}
          </Text>
        )}
        <Box flexDirection="row">
          <Text dimColor>
            {done}/{m.stories.length}
            {'  '}
          </Text>
          {m.stories.map(s => (
            <Box key={`sq-${s.id}`} hover={{ scope: `mb-${s.id}` }} paddingRight={1}>
              <Text color={COLOR[s.status]}>{GLYPH[s.status]}</Text>
            </Box>
          ))}
          {now && (
            <Box flexShrink={1}>
              <Text wrap="wrap" maxLines={2}>
                <Text dimColor> {now.status === 'blocked' ? 'travado:' : 'agora:'} </Text>
                <Text color={COLOR[now.status]}>{now.title}</Text>
              </Text>
            </Box>
          )}
        </Box>
        {m.stories.map(s => (
          <Box display="none" hover={{ scope: `mb-${s.id}`, display: 'flex' }}>
            <Text wrap="wrap" maxLines={3}>
              <Text color={COLOR[s.status]}>
                {s.id} · {LABEL[s.status]}
              </Text>
              <Text>
                {' — '}
                {s.title}
                {s.detail ? `: ${s.detail}` : ''}
              </Text>
            </Text>
          </Box>
        ))}
      </Box>
    )
  })
}
