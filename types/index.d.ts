export type StoryStatus = 'todo' | 'doing' | 'done' | 'blocked'
export type Story = { id: string; title: string; detail?: string; status: StoryStatus }
export type Mission = {
  // Título em linguagem simples sugerido pelo Claude; versões antigas gravaram sem ele.
  title?: string
  feature: string
  ref: string
  source: string
  sprint: string
  summary: string
  emblem: string
  stories: Story[]
  updatedAt: number
}

// O emoji que identifica o chat entre os abertos, e desde quando (ms).
export type Ident = { emoji: string; since: number }

declare module 'claude-code' {
  interface PluginState {
    'mission-band': { mission: Shaped<Mission | null>; staleTurns: number; tick: number; userTitle: string | null; editing: boolean; ident: Ident | null; expanded: boolean; inspected: string | null }
  }
}
