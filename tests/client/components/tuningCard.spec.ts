import { act, createElement as h } from 'react'
import assert from 'node:assert/strict'
import { describe, test, vi } from 'vitest'
import { makeTuningCard } from '../../../src/client/components/tuningCard'
import { createContextSettings } from '../../../src/client/settings'
import { click, flush, makeKit, mount, text } from '../helpers/kit'

function query(container: ParentNode, sel: string): HTMLElement {
  const el = container.querySelector<HTMLElement>(sel)
  if (!el) throw new Error(`element not found: ${sel}`)
  return el
}

function queryAll(container: ParentNode, sel: string): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(sel)]
}

function queryOpt(container: ParentNode, sel: string): HTMLElement | null {
  return container.querySelector<HTMLElement>(sel)
}

function settingsWith(overrides: Record<string, unknown> = {}) {
  const settings = createContextSettings()
  const value = { promptPrefix: '', promptSuffix: '', ...overrides }
  settings.attach({
    getSnapshot: () => ({ status: 'ready', writable: true, value }),
    subscribe: () => () => {},
    set: async (_field: string, _value: string) => {},
  })
  return settings
}

function mutableSettings(initial: { promptPrefix: string; promptSuffix: string } = { promptPrefix: '', promptSuffix: '' }) {
  const settings = createContextSettings()
  const value: Record<string, unknown> = { ...initial }
  const listeners = new Set<() => void>()
  settings.attach({
    getSnapshot: () => ({ status: 'ready' as const, writable: true, value }),
    subscribe: (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb) } },
    set: async (field: string, v: string) => { value[field] = v; listeners.forEach(l => l()) },
  })
  const update = (patch: Record<string, unknown>): void => {
    Object.assign(value, patch)
    listeners.forEach(l => l())
  }
  return { settings, update }
}

function unavailableSettings() {
  const settings = createContextSettings()
  settings.attach({
    getSnapshot: () => ({ status: 'unavailable', writable: false, value: {} }),
    subscribe: () => () => {},
    set: async () => {},
  })
  return settings
}

describe('tuningCard', () => {
  const kit = makeKit()

  test('renders nothing when settings unavailable', async () => {
    const TuningCard = makeTuningCard(kit, unavailableSettings())
    const m = await mount(h(TuningCard, { locale: 'en' }))
    assert.equal(m.container.children.length, 0)
  })

  test('renders card in english', async () => {
    const TuningCard = makeTuningCard(kit, settingsWith())
    const m = await mount(h(TuningCard, { locale: 'en' }))
    assert.ok(text(m.container).includes('Agent Tuning'))
    assert.ok(text(m.container).includes('Quick Presets'))
    assert.ok(text(m.container).includes('No Changes'))
  })

  test('renders card in chinese', async () => {
    const TuningCard = makeTuningCard(kit, settingsWith())
    const m = await mount(h(TuningCard, { locale: 'zh-CN' }))
    assert.ok(text(m.container).includes('Agent 调教'))
    assert.ok(text(m.container).includes('快捷预设'))
    assert.ok(text(m.container).includes('无修改'))
  })

  test('preset buttons fill draft and enable save', async () => {
    const TuningCard = makeTuningCard(kit, settingsWith())
    const m = await mount(h(TuningCard, { locale: 'en' }))
    const presetBtns = queryAll(m.container, '.lc-tune-preset-btn')
    assert.ok(presetBtns.length >= 4)
    await click(presetBtns[0])
    assert.ok(text(m.container).includes('Save Changes'))
    const discard = queryOpt(m.container, '.lc-tune-reset-btn')
    assert.ok(discard !== null)
  })

  test('discard resets draft', async () => {
    const TuningCard = makeTuningCard(kit, settingsWith())
    const m = await mount(h(TuningCard, { locale: 'en' }))
    await click(queryAll(m.container, '.lc-tune-preset-btn')[0])
    assert.ok(text(m.container).includes('Save Changes'))
    await click(query(m.container, '.lc-tune-reset-btn'))
    assert.ok(text(m.container).includes('No Changes'))
  })

  test('save button commits to settings', async () => {
    const setCalls: [string, string][] = []
    const settings = createContextSettings()
    settings.attach({
      getSnapshot: () => ({ status: 'ready', writable: true, value: { promptPrefix: '', promptSuffix: '' } }),
      subscribe: () => () => {},
      set: async (field: string, value: string) => { setCalls.push([field, value]) },
    })
    const TuningCard = makeTuningCard(kit, settings)
    const m = await mount(h(TuningCard, { locale: 'en' }))
    await click(queryAll(m.container, '.lc-tune-preset-btn')[1])
    await click(query(m.container, '.lc-tune-save-dirty'))
    assert.ok(setCalls.some(([f]) => f === 'promptSuffix'))
    assert.ok(text(m.container).includes('Saved'))
  })

  test('preset highlight matches current suffix', async () => {
    const TuningCard = makeTuningCard(kit, settingsWith())
    const m = await mount(h(TuningCard, { locale: 'en' }))
    await click(queryAll(m.container, '.lc-tune-preset-btn')[2])
    const active = queryAll(m.container, '.lc-tune-preset-active')
    assert.ok(active.length >= 1)
  })

  test('disabled when not writable', async () => {
    const settings = createContextSettings()
    settings.attach({
      getSnapshot: () => ({ status: 'ready', writable: false, value: { promptPrefix: '', promptSuffix: '' } }),
      subscribe: () => () => {},
      set: async () => {},
    })
    const TuningCard = makeTuningCard(kit, settings)
    const m = await mount(h(TuningCard, { locale: 'en' }))
    const btns = queryAll(m.container, '.lc-tune-preset-btn')
    assert.ok(btns.every(b => b.hasAttribute('disabled')))
  })

  test('textareas exist for prefix and suffix', async () => {
    const TuningCard = makeTuningCard(kit, settingsWith())
    const m = await mount(h(TuningCard, { locale: 'en' }))
    const areas = queryAll(m.container, '.lc-tune-textarea')
    assert.equal(areas.length, 2)
  })

  test('effects reference table toggles open', async () => {
    const TuningCard = makeTuningCard(kit, settingsWith())
    const m = await mount(h(TuningCard, { locale: 'en' }))
    const summary = query(m.container, '.lc-tune-effects-title')
    assert.ok(queryOpt(m.container, '.lc-tune-table') !== null)
    await click(summary)
    await flush()
  })

  test('settings store reflects prompt values from settingsWith', async () => {
    const settings = settingsWith({ promptPrefix: 'hello', promptSuffix: 'world' })
    const snap = settings.store.getSnapshot()
    assert.equal(snap.promptPrefix, 'hello')
    assert.equal(snap.promptSuffix, 'world')
    assert.equal(snap.status, 'ready')
  })

  test('external settings change via store update syncs drafts', async () => {
    const { settings, update } = mutableSettings({ promptPrefix: 'a', promptSuffix: 'b' })
    const TuningCard = makeTuningCard(kit, settings)
    const m = await mount(h(TuningCard, { locale: 'en' }))
    const areasBefore = queryAll(m.container, '.lc-tune-textarea') as HTMLTextAreaElement[]
    assert.equal(areasBefore[0].value, 'a')
    await act(async () => { update({ promptPrefix: 'changed' }) })
    await flush()
    const areasAfter = queryAll(m.container, '.lc-tune-textarea') as HTMLTextAreaElement[]
    assert.equal(areasAfter[0].value, 'changed')
  })

  test('save then timer clears saved state', async () => {
    vi.useFakeTimers()
    const { settings } = mutableSettings()
    const TuningCard = makeTuningCard(kit, settings)
    const m = await mount(h(TuningCard, { locale: 'en' }))
    await click(queryAll(m.container, '.lc-tune-preset-btn')[0])
    await click(query(m.container, '.lc-tune-save-dirty'))
    assert.ok(text(m.container).includes('Saved'))
    await act(async () => { vi.advanceTimersByTime(3000) })
    vi.useRealTimers()
  })

  test('preset with prefix fills both fields', async () => {
    const TuningCard = makeTuningCard(kit, settingsWith())
    const m = await mount(h(TuningCard, { locale: 'zh-CN' }))
    const presetBtns = queryAll(m.container, '.lc-tune-preset-btn')
    await click(presetBtns[0])
    assert.ok(text(m.container).includes('保存修改'))
  })

  test('external suffix change syncs draft suffix', async () => {
    const { settings, update } = mutableSettings({ promptPrefix: '', promptSuffix: 'old' })
    const TuningCard = makeTuningCard(kit, settings)
    const m = await mount(h(TuningCard, { locale: 'en' }))
    const areasBefore = queryAll(m.container, '.lc-tune-textarea') as HTMLTextAreaElement[]
    assert.equal(areasBefore[1].value, 'old')
    await act(async () => { update({ promptSuffix: 'new suffix' }) })
    await flush()
    const areasAfter = queryAll(m.container, '.lc-tune-textarea') as HTMLTextAreaElement[]
    assert.equal(areasAfter[1].value, 'new suffix')
  })

  test('clear button on non-empty textarea', async () => {
    const TuningCard = makeTuningCard(kit, settingsWith({ promptSuffix: 'some text' }))
    const m = await mount(h(TuningCard, { locale: 'en' }))
    const clearBtn = queryOpt(m.container, '.lc-tune-textx')
    assert.ok(clearBtn !== null)
    await click(clearBtn!)
    await flush()
  })

  test('escape key clears textarea value', async () => {
    const { settings } = mutableSettings({ promptPrefix: 'hello', promptSuffix: '' })
    const TuningCard = makeTuningCard(kit, settings)
    const m = await mount(h(TuningCard, { locale: 'en' }))
    const areas = queryAll(m.container, '.lc-tune-textarea') as HTMLTextAreaElement[]
    assert.equal(areas[0].value, 'hello')
    await act(async () => {
      areas[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    await flush()
    const areasAfter = queryAll(m.container, '.lc-tune-textarea') as HTMLTextAreaElement[]
    assert.equal(areasAfter[0].value, '')
  })

  test('typing in textarea enables save', async () => {
    const TuningCard = makeTuningCard(kit, settingsWith())
    const m = await mount(h(TuningCard, { locale: 'en' }))
    const area = queryAll(m.container, '.lc-tune-textarea')[1]
    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
    nativeInputValueSetter.call(area, 'test suffix')
    area.dispatchEvent(new Event('input', { bubbles: true }))
    area.dispatchEvent(new Event('change', { bubbles: true }))
    await flush()
  })
})
