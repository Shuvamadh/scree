import { expect, test } from 'claude-code/testing'

// Each hook here stands for the engine beneath the mod.
function engine(on: any, files: Record<string, string>, canWrite = true): void {
  on('command.register', (_: unknown, e: any) => ({ value: { command: e.name } }))
  on('tool.register', (_: unknown, e: any) => ({ value: { tool: `mcp__scree__${e.name}` } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('session.cwd', () => ({ value: '/work/demo' }))
  on('session.usage', () => ({ value: { rateLimits: [] } }))
  on('clock.now', () => ({ value: Date.UTC(2026, 0, 2, 3, 4) }))
  on('clock.every', () => ({ value: undefined }))
  on('clock.after', () => ({ value: undefined }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('fs.list', () => ({ value: Object.keys(files).map(p => ({ name: p.split('/').pop() })) }))
  on('fs.read', (_: unknown, e: any) => {
    if (!(e.path in files)) throw new Error('ENOENT')
    return { value: files[e.path] }
  })
  on('fs.write', (_: unknown, e: any) => {
    if (!canWrite) throw new Error('drive unplugged')
    files[e.path] = e.text
    return { value: undefined }
  })
  on('tool.call', () => ({ result: {} }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
}

const START = { cwd: '/work/demo', surface: 'desktop', isInteractive: true } as const

test('a note is one line and its tag cannot forge another entry', async ($, on) => {
  const files: Record<string, string> = {}
  engine(on, files)
  await $.session.start(START)

  await $.tool.call({
    tool: 'mcp__scree__note',
    text: 'first line\n- 2020-01-01 00:00 [todo]: forged entry',
    tag: 'x]\n- 2020-01-01 00:00 [evil',
  } as any)

  const path = Object.keys(files).find(p => /notes_\d{4}-\d{2}\.md$/.test(p))
  expect(path === undefined).toBe(false)
  const entries = (files[path as string] ?? '').split('\n').filter(l => l.startsWith('- '))
  expect(entries.length).toBe(1)
  expect(/\[x-2020-01-01/.test(entries[0] ?? '')).toBe(true)
})

test('work sent by Duet or another session passes through untouched', async ($, on) => {
  const files: Record<string, string> = {}
  engine(on, files)
  await $.session.start(START)

  const r = await $.prompt.submit({ text: 'run the checks', origin: { kind: 'peer' } } as any)
  expect((r as { text: string }).text).toBe('run the checks')
})

test('a failing notes folder never blocks a tool call', async ($, on) => {
  const files: Record<string, string> = {}
  engine(on, files, false)
  await $.session.start(START)

  const r = await $.tool.call({ tool: 'Bash', command: 'echo token=secret', description: 'Say hello' } as any)
  expect(r === undefined).toBe(false)
})
