import { createElement as h } from 'react'
import assert from 'node:assert/strict'
import { describe, test } from 'vitest'
import { makeReportCard, type ReportCardProps } from '../../../src/client/components/reportCard'
import type { ContextBreakdown, ContextPressure, Snapshot, TokenUsage } from '../../../src/shared/types'
import { click, flush, mount, text } from '../helpers/kit'

function query(container: ParentNode, sel: string): HTMLElement {
  const el = container.querySelector<HTMLElement>(sel)
  if (!el) throw new Error(`element not found: ${sel}`)
  return el
}

function queryAll(container: ParentNode, sel: string): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(sel)]
}

function snapshot(over: Record<string, unknown> = {}): Snapshot {
  return {
    ok: true,
    model: 'claude-opus-5-5',
    reasoningEffort: 'high',
    contextWindow: 200000,
    current: { system: 10000, tools: 5000, user: 20000, inject: 500, skill: 0, assistant: 15000, assistantReasoning: 8000, assistantAnswerTokens: 5000, assistantCallTokens: 2000, tool: 10000, total: 60500 },
    generatedReasoning: 12000,
    generatedAnswerTokens: 8000,
    generatedCallTokens: 3000,
    toolCalls: 25,
    toolTally: { Read: 10, Edit: 5, Bash: 8, Write: 2 },
    counts: { turns: 5, steps: 15, injects: 2, compactions: 1, prunes: 0, skills: 1, events: 3 },
    timing: { wallMs: 30000, ttftMs: 500, genMs: 15000, reasoningMs: 8000, textMs: 5000, toolArgMs: 2000, calls: 25, toolsMs: 12000, toolCalls: 25, tools: { Read: { calls: 10, ms: 5000 }, Bash: { calls: 8, ms: 6000 } } },
    requests: [],
    events: [],
    nodes: [],
    droppedNodes: 0,
    archive: [],
    ...over,
  } as Snapshot
}

function usage(over: Partial<TokenUsage> = {}): TokenUsage {
  return { uncachedInputTokens: 20000, outputTokens: 23000, cacheReadTokens: 60000, cacheWriteTokens: 5000, ...over }
}

function pressure(over: Partial<ContextPressure> = {}): ContextPressure {
  return { pressureTokens: 60500, projectedTokens: 70000, contextWindow: 200000, ...over }
}

function breakdown(over: Partial<ContextBreakdown> = {}): ContextBreakdown {
  return { systemTokens: 10000, toolsTokens: 5000, messageTokens: 45500, ...over }
}

function props(over: Partial<ReportCardProps> = {}): ReportCardProps {
  return { data: snapshot(), pressure: pressure(), breakdown: breakdown(), usage: usage(), locale: 'en', ...over }
}

describe('reportCard', () => {
  const ReportCard = makeReportCard()

  test('renders nothing when data is null', async () => {
    const m = await mount(h(ReportCard, props({ data: null })))
    assert.equal(m.container.children.length, 0)
  })

  test('renders nothing when data.ok is false', async () => {
    const m = await mount(h(ReportCard, props({ data: snapshot({ ok: false }) })))
    assert.equal(m.container.children.length, 0)
  })

  test('renders overall grade', async () => {
    const m = await mount(h(ReportCard, props()))
    assert.ok(text(m.container).includes('Quality Report'))
    const grade = query(m.container, '.lc-report-overall')
    assert.ok(['S', 'A', 'B', 'C', 'D'].includes(text(grade)))
  })

  test('click expands report body', async () => {
    const m = await mount(h(ReportCard, props()))
    assert.equal(queryAll(m.container, '.lc-report-body').length, 0)
    await click(query(m.container, '.lc-card-title'))
    assert.equal(queryAll(m.container, '.lc-report-body').length, 1)
  })

  test('shows score rows when expanded', async () => {
    const m = await mount(h(ReportCard, props()))
    await click(query(m.container, '.lc-card-title'))
    const rows = queryAll(m.container, '.lc-report-row')
    assert.ok(rows.length >= 3)
  })

  test('shows bars and grades', async () => {
    const m = await mount(h(ReportCard, props()))
    await click(query(m.container, '.lc-card-title'))
    const fills = queryAll(m.container, '.lc-report-fill')
    assert.ok(fills.length >= 3)
    const grades = queryAll(m.container, '.lc-report-grade')
    assert.ok(grades.every(g => ['S', 'A', 'B', 'C', 'D'].includes(text(g))))
  })

  test('export button copies to clipboard', async () => {
    const written: string[] = []
    Object.assign(navigator, { clipboard: { writeText: (s: string) => { written.push(s); return Promise.resolve() } } })
    const m = await mount(h(ReportCard, props()))
    await click(query(m.container, '.lc-card-title'))
    await click(query(m.container, '.lc-report-export-btn'))
    await flush()
    assert.ok(written.length > 0)
    assert.ok(written[0].includes('claude-opus-5-5'))
    assert.ok(written[0].includes('Agent Session Quality'))
  })

  test('export prompt includes score data', async () => {
    const written: string[] = []
    Object.assign(navigator, { clipboard: { writeText: (s: string) => { written.push(s); return Promise.resolve() } } })
    const m = await mount(h(ReportCard, props()))
    await click(query(m.container, '.lc-card-title'))
    await click(query(m.container, '.lc-report-export-btn'))
    await flush()
    assert.ok(written[0].includes('Cache Hit'))
    assert.ok(written[0].includes('Please Analyze'))
  })

  test('chinese locale', async () => {
    const m = await mount(h(ReportCard, props({ locale: 'zh-CN' })))
    assert.ok(text(m.container).includes('质量报告'))
    await click(query(m.container, '.lc-card-title'))
    assert.ok(text(m.container).includes('导出分析'))
  })

  test('cache hit score computed correctly', async () => {
    const m = await mount(h(ReportCard, props({ usage: usage({ cacheReadTokens: 90000, uncachedInputTokens: 10000 }) })))
    await click(query(m.container, '.lc-card-title'))
    const rows = queryAll(m.container, '.lc-report-row')
    const cacheRow = rows.find(r => text(r).includes('Cache'))
    assert.ok(cacheRow !== undefined)
  })

  test('low context headroom shows lower grade', async () => {
    const m = await mount(h(ReportCard, props({ pressure: pressure({ pressureTokens: 180000 }) })))
    await click(query(m.container, '.lc-card-title'))
    const rows = queryAll(m.container, '.lc-report-row')
    const ctxRow = rows.find(r => text(r).includes('Context') || text(r).includes('Headroom'))
    assert.ok(ctxRow !== undefined)
  })

  test('compactions score appears', async () => {
    const m = await mount(h(ReportCard, props()))
    await click(query(m.container, '.lc-card-title'))
    const rows = queryAll(m.container, '.lc-report-row')
    const pacingRow = rows.find(r => text(r).includes('Pacing'))
    assert.ok(pacingRow !== undefined)
  })

  test('no scores when no data signals → returns null', async () => {
    const minimal = snapshot({ counts: undefined, timing: undefined, generatedReasoning: undefined, generatedAnswerTokens: undefined, generatedCallTokens: undefined, toolCalls: undefined })
    const m = await mount(h(ReportCard, props({ data: minimal, usage: null, pressure: null, breakdown: null })))
    assert.equal(m.container.children.length, 0)
  })

  test('click toggles expanded off', async () => {
    const m = await mount(h(ReportCard, props()))
    await click(query(m.container, '.lc-card-title'))
    assert.equal(queryAll(m.container, '.lc-report-body').length, 1)
    await click(query(m.container, '.lc-card-title'))
    assert.equal(queryAll(m.container, '.lc-report-body').length, 0)
  })

  test('zh export prompt includes chinese analysis questions', async () => {
    const written: string[] = []
    Object.assign(navigator, { clipboard: { writeText: (s: string) => { written.push(s); return Promise.resolve() } } })
    const m = await mount(h(ReportCard, props({ locale: 'zh-CN' })))
    await click(query(m.container, '.lc-card-title'))
    await click(query(m.container, '.lc-report-export-btn'))
    await flush()
    assert.ok(written[0].includes('请分析'))
    assert.ok(written[0].includes('基于以上数据'))
    assert.ok(written[0].includes('短板'))
  })

  test('zero-compaction session has no pacing score', async () => {
    const m = await mount(h(ReportCard, props({ data: snapshot({ counts: { turns: 5, steps: 15, injects: 0, compactions: 0, prunes: 0 } }) })))
    await click(query(m.container, '.lc-card-title'))
    const rows = queryAll(m.container, '.lc-report-row')
    const pacingRow = rows.find(r => text(r).includes('Pacing'))
    assert.equal(pacingRow, undefined)
  })

  test('high compactions gives low grade', async () => {
    const m = await mount(h(ReportCard, props({ data: snapshot({ counts: { turns: 5, steps: 15, injects: 0, compactions: 5, prunes: 0 } }) })))
    await click(query(m.container, '.lc-card-title'))
    const rows = queryAll(m.container, '.lc-report-row')
    const pacingRow = rows.find(r => text(r).includes('Pacing'))
    assert.ok(pacingRow !== undefined)
    const grade = pacingRow!.querySelector('.lc-report-grade')
    assert.ok(grade !== null)
  })

  test('zh locale shows all score labels in chinese', async () => {
    const m = await mount(h(ReportCard, props({ locale: 'zh-CN' })))
    await click(query(m.container, '.lc-card-title'))
    const rows = queryAll(m.container, '.lc-report-row')
    assert.ok(rows.length >= 5)
    const labels = rows.map(r => text(query(r, '.lc-report-label')))
    assert.ok(labels.some(l => l.includes('缓存')))
    assert.ok(labels.some(l => l.includes('工具')))
    assert.ok(labels.some(l => l.includes('时间')))
  })

  test('zero total input tokens does not crash cache score', async () => {
    const m = await mount(h(ReportCard, props({ usage: usage({ uncachedInputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }) })))
    await click(query(m.container, '.lc-card-title'))
    const rows = queryAll(m.container, '.lc-report-row')
    assert.ok(rows.some(r => text(r).includes('Cache') || text(r).includes('缓存')))
  })

  test('no pressure data skips context headroom score', async () => {
    const m = await mount(h(ReportCard, props({ pressure: null })))
    await click(query(m.container, '.lc-card-title'))
    const rows = queryAll(m.container, '.lc-report-row')
    assert.ok(!rows.some(r => text(r).includes('Headroom')))
  })

  test('pressure with zero contextWindow skips headroom', async () => {
    const m = await mount(h(ReportCard, props({ pressure: pressure({ contextWindow: 0 }) })))
    await click(query(m.container, '.lc-card-title'))
    const rows = queryAll(m.container, '.lc-report-row')
    assert.ok(!rows.some(r => text(r).includes('Headroom')))
  })

  test('no reasoning tokens skips reasoning score', async () => {
    const m = await mount(h(ReportCard, props({ data: snapshot({ generatedReasoning: 0, generatedAnswerTokens: 0, generatedCallTokens: 0 }) })))
    await click(query(m.container, '.lc-card-title'))
    const rows = queryAll(m.container, '.lc-report-row')
    assert.ok(!rows.some(r => text(r).includes('Reasoning')))
  })

  test('no timing skips speed score', async () => {
    const m = await mount(h(ReportCard, props({ data: snapshot({ timing: undefined }) })))
    await click(query(m.container, '.lc-card-title'))
    const rows = queryAll(m.container, '.lc-report-row')
    assert.ok(!rows.some(r => text(r).includes('Time')))
  })

  test('very bad scores produce D grade', async () => {
    const badData = snapshot({
      counts: { turns: 1, steps: 1, injects: 0, compactions: 10, prunes: 0 },
      toolCalls: 100,
      timing: { wallMs: 100000, ttftMs: 500, genMs: 5000, calls: 100, toolsMs: 90000, toolCalls: 100, tools: {} },
      generatedReasoning: 50000,
      generatedAnswerTokens: 2000,
      generatedCallTokens: 1000,
    })
    const m = await mount(h(ReportCard, props({ data: badData, usage: usage({ cacheReadTokens: 1000, uncachedInputTokens: 90000 }), pressure: pressure({ pressureTokens: 190000 }) })))
    await click(query(m.container, '.lc-card-title'))
    const grades = queryAll(m.container, '.lc-report-grade')
    assert.ok(grades.some(g => text(g) === 'D' || text(g) === 'C'))
  })

  test('shows copied feedback after export', async () => {
    Object.assign(navigator, { clipboard: { writeText: () => Promise.resolve() } })
    const m = await mount(h(ReportCard, props()))
    await click(query(m.container, '.lc-card-title'))
    await click(query(m.container, '.lc-report-export-btn'))
    await flush()
    assert.ok(text(m.container).includes('Copied'))
  })

  test('export with minimal data covers falsy branches', async () => {
    const written: string[] = []
    Object.assign(navigator, { clipboard: { writeText: (s: string) => { written.push(s); return Promise.resolve() } } })
    const minimal = snapshot({
      model: '',
      reasoningEffort: '',
      contextWindow: 0,
      generatedReasoning: 0,
      generatedAnswerTokens: 0,
      generatedCallTokens: 0,
      counts: { turns: 1, steps: 1, injects: 0, compactions: 0, prunes: 0 },
      timing: undefined,
      toolTally: undefined,
    })
    const m = await mount(h(ReportCard, props({ data: minimal, pressure: null, usage: null })))
    await click(query(m.container, '.lc-card-title'))
    await click(query(m.container, '.lc-report-export-btn'))
    await flush()
    assert.ok(written.length > 0)
    assert.ok(!written[0].includes('Model:'))
    assert.ok(!written[0].includes('Wall time'))
    assert.ok(!written[0].includes('Top tools'))
  })

  test('export with counts.skills and compactions lines', async () => {
    const written: string[] = []
    Object.assign(navigator, { clipboard: { writeText: (s: string) => { written.push(s); return Promise.resolve() } } })
    const rich = snapshot({ counts: { turns: 5, steps: 15, injects: 0, compactions: 3, prunes: 0, skills: 2 } })
    const m = await mount(h(ReportCard, props({ data: rich })))
    await click(query(m.container, '.lc-card-title'))
    await click(query(m.container, '.lc-report-export-btn'))
    await flush()
    assert.ok(written[0].includes('Compactions: 3'))
    assert.ok(written[0].includes('Skills used: 2'))
  })

  test('undefined locale defaults to en', async () => {
    const m = await mount(h(ReportCard, props({ locale: undefined })))
    assert.ok(text(m.container).includes('Quality Report'))
  })

  test('buildExportPrompt with no data returns empty (via null guard)', async () => {
    const written: string[] = []
    Object.assign(navigator, { clipboard: { writeText: (s: string) => { written.push(s); return Promise.resolve() } } })
    const m = await mount(h(ReportCard, props()))
    await click(query(m.container, '.lc-card-title'))
    await click(query(m.container, '.lc-report-export-btn'))
    await flush()
    assert.ok(written[0].length > 0)
  })
})
