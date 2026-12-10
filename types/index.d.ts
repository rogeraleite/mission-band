export type StoryStatus = 'todo' | 'doing' | 'done' | 'blocked'
export type Story = { id: string; title: string; detail?: string; status: StoryStatus }
export type Mission = {
  feature: string
  ref: string
  source: string
  sprint: string
  summary: string
  emblem: string
  stories: Story[]
  updatedAt: number
}

declare module 'claude-code' {
  interface PluginState {
    'mission-band': { mission: Shaped<Mission | null>; staleTurns: number; tick: number }
  }
}
