import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Mission, Story, StoryStatus } from '../types'

const TOOL = 'mission_update'
const mission = atom({ plugin: 'mission-band', key: 'mission' } as const, null, { shape: 'mission-2' })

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
    summary: { type: 'string', description: 'Uma frase curta: o que está sendo construído e em que pé está.' },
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
    summary: text(input.summary, 200),
    emblem: text(input.emblem, 8, '🧭'),
    stories,
    updatedAt: now,
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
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
    } catch (error) {
      return { deny: `não consegui gravar a missão: ${String(error)}` }
    }
    const done = parsed.stories.filter(s => s.status === 'done').length

    return { result: `Faixa atualizada: ${done}/${parsed.stories.length} feitas.` }
  })

  // Linha 1: emblema, feature e sprint. Linha 2: progresso, quadradinhos e a story atual.
  // Linha 3 só aparece com o mouse sobre um quadradinho, sem sobrepor nada.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const m = await read($, mission)
    if (m === null || e.props.hasSurvey) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const done = m.stories.filter(s => s.status === 'done').length
    const now = m.stories.find(s => s.status === 'blocked') ?? m.stories.find(s => s.status === 'doing')

    return (
      <Box key="mission" flexDirection="column">
        <Text wrap="truncate-end">
          {m.emblem} <Text bold>{m.feature}</Text>
          <Text dimColor> · {m.sprint}</Text>
          {m.summary !== '' && <Text dimColor> — {m.summary}</Text>}
        </Text>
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
              <Text wrap="truncate-end">
                <Text dimColor> {now.status === 'blocked' ? 'travado:' : 'agora:'} </Text>
                <Text color={COLOR[now.status]}>{now.title}</Text>
              </Text>
            </Box>
          )}
        </Box>
        {m.stories.map(s => (
          <Box display="none" hover={{ scope: `mb-${s.id}`, display: 'flex' }}>
            <Text wrap="truncate-end">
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
