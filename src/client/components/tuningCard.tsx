import { useState, useRef, useEffect, useCallback, useSyncExternalStore, type ReactElement } from 'react'
import type { ContextSettings } from '../settings'
import type { ViewKit } from '../viewkit'
import { IconSettings } from '../primitives'
import { ClearButton, clearOnEscape } from './clearableInput'

interface TuningPreset {
  label: string
  hint: string
  prefix: string
  suffix: string
}

const PRESETS_ZH: TuningPreset[] = [
  {
    label: '省 Token',
    hint: '压缩输出，减少无效工具调用 → 省 30-50% token',
    prefix: '',
    suffix: '回答简洁，不超过3句话，除非我要求详细。调用工具前先判断已有信息是否足够回答，足够则不调用。',
  },
  {
    label: '精准编码',
    hint: '最短 diff，先 grep 再改 → 减少返工轮次',
    prefix: '',
    suffix: '写代码时：无注释，不过度工程，最短可用 diff。改之前先 grep 所有调用方，确认影响范围。一次改对，不要来回修。',
  },
  {
    label: '收窄子 Agent',
    hint: '限制子 Agent 范围 → 减少 Fleet token 浪费',
    prefix: '',
    suffix: '你是子 Agent，只做被分配的具体任务，不要扩展范围，不要主动探索无关文件，完成后立即汇报结果。',
  },
  {
    label: '减少工具滥用',
    hint: '强制先说理由再调工具 → 工具调用减少 40-60%',
    prefix: '',
    suffix: '每次调用工具前，先用一句话说明为什么必须调用这个工具。如果上下文中已有答案，直接回答，不要调用工具。读文件只读需要的部分，不要读整个文件。',
  },
]

const PRESETS_EN: TuningPreset[] = [
  {
    label: 'Save Tokens',
    hint: 'Compress output, reduce unnecessary tool calls → save 30-50% tokens',
    prefix: '',
    suffix: 'Be concise, max 3 sentences unless asked for detail. Before calling a tool, check if existing context already has the answer.',
  },
  {
    label: 'Precise Coding',
    hint: 'Shortest diff, grep before edit → fewer rework rounds',
    prefix: '',
    suffix: 'No comments, no over-engineering, shortest working diff. Grep all callers before editing. Get it right the first time.',
  },
  {
    label: 'Narrow Subagent',
    hint: 'Restrict subagent scope → less Fleet token waste',
    prefix: '',
    suffix: 'You are a subagent. Do only the assigned task. Do not explore unrelated files. Report result immediately when done.',
  },
  {
    label: 'Reduce Tool Abuse',
    hint: 'Force justification before tool call → 40-60% fewer tool calls',
    prefix: '',
    suffix: 'Before every tool call, state in one sentence why it is necessary. If the answer is already in context, answer directly. Read only the needed part of files.',
  },
]

interface TuningTextProps {
  label: string
  value: string
  draft: string
  placeholder: string
  disabled: boolean
  clearLabel: string
  onChange: (text: string) => void
}

function TuningText(props: TuningTextProps): ReactElement {
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const rows = Math.min(6, Math.max(2, props.draft.split('\n').length))
  const clear = (): void => { props.onChange(''); areaRef.current?.focus() }
  return (
    <div className="lc-tune-field">
      <span className="lc-tune-label">{props.label}</span>
      <div className="lc-tune-textwrap">
        <textarea
          ref={areaRef}
          className="lc-tune-textarea"
          rows={rows}
          placeholder={props.placeholder}
          disabled={props.disabled}
          value={props.draft}
          data-lc-clearable=""
          onChange={(e) => { props.onChange(e.target.value) }}
          onKeyDown={(e) => { clearOnEscape(e, clear) }}
        />
        {!props.disabled && props.draft !== '' ? (
          <ClearButton label={props.clearLabel} className="lc-tune-textx" onClick={clear} />
        ) : null}
      </div>
    </div>
  )
}

const SAVED_FADE_MS = 2000

interface TuningCardProps {
  locale?: string
}

export function makeTuningCard(kit: ViewKit, settings: ContextSettings): (props: TuningCardProps) => ReactElement | null {
  const { t } = kit

  return function TuningCard(props: TuningCardProps): ReactElement | null {
    const sub = (cb: () => void): (() => void) => settings.store.subscribe(cb)
    const snap = (): ReturnType<typeof settings.store.getSnapshot> => settings.store.getSnapshot()
    const state = useSyncExternalStore(sub, snap)
    const prefix = state.promptPrefix
    const suffix = state.promptSuffix
    const [draftPrefix, setDraftPrefix] = useState(prefix)
    const [draftSuffix, setDraftSuffix] = useState(suffix)
    const [saved, setSaved] = useState(false)
    const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const [activePreset, setActivePreset] = useState<string | null>(null)
    const externalPrefix = useRef(prefix)
    const externalSuffix = useRef(suffix)

    if (externalPrefix.current !== prefix) {
      externalPrefix.current = prefix
      setDraftPrefix(prefix)
    }
    if (externalSuffix.current !== suffix) {
      externalSuffix.current = suffix
      setDraftSuffix(suffix)
    }

    useEffect(() => () => { if (savedTimer.current !== null) clearTimeout(savedTimer.current) }, [])

    const save = useCallback((): void => {
      if (draftPrefix !== prefix) settings.set('promptPrefix', draftPrefix)
      if (draftSuffix !== suffix) settings.set('promptSuffix', draftSuffix)
      externalPrefix.current = draftPrefix
      externalSuffix.current = draftSuffix
      setSaved(true)
      if (savedTimer.current !== null) clearTimeout(savedTimer.current)
      savedTimer.current = setTimeout(() => { setSaved(false) }, SAVED_FADE_MS)
    }, [draftPrefix, draftSuffix, prefix, suffix])

    if (state.status === 'unavailable') return null
    const disabled = state.status !== 'ready' || !state.writable

    const isZh = (props.locale ?? 'en').startsWith('zh')
    const presets = isZh ? PRESETS_ZH : PRESETS_EN
    const dirty = draftPrefix !== prefix || draftSuffix !== suffix

    const applyPreset = (p: TuningPreset): void => {
      if (disabled) return
      if (p.prefix) setDraftPrefix(p.prefix)
      setDraftSuffix(p.suffix)
      setActivePreset(p.label)
    }

    const matchedPreset = presets.find(p => p.suffix === draftSuffix && (p.prefix === '' || p.prefix === draftPrefix))

    return (
      <div className="lc-tune-card">
        <div className="lc-card-title">
          <span className="lc-card-title-text">
            <IconSettings size={14} />
            {isZh ? 'Agent 调教' : 'Agent Tuning'}
          </span>
          <span className="lc-tune-status">
            {saved ? (
              <span className="lc-tune-saved">{isZh ? '已保存 ✓' : 'Saved ✓'}</span>
            ) : (
              <span className="lc-card-sub">
                {isZh ? '修改从下一轮对话生效' : 'Takes effect next turn'}
              </span>
            )}
          </span>
        </div>

        <div className="lc-tune-presets">
          <span className="lc-tune-presets-label">{isZh ? '快捷预设' : 'Quick Presets'}</span>
          <div className="lc-tune-preset-row">
            {presets.map((p) => {
              const active = matchedPreset?.label === p.label || activePreset === p.label
              return (
                <button
                  key={p.label}
                  type="button"
                  className={'lc-tune-preset-btn' + (active ? ' lc-tune-preset-active' : '')}
                  disabled={disabled}
                  title={p.hint}
                  onClick={() => { applyPreset(p) }}
                >
                  {p.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="lc-tune-effects">
          <details>
            <summary className="lc-tune-effects-title">{isZh ? '旋钮 → 效果对照' : 'Knob → Effect Reference'}</summary>
            <table className="lc-tune-table">
              <thead>
                <tr>
                  <th>{isZh ? '调什么' : 'Knob'}</th>
                  <th>{isZh ? '效果' : 'Effect'}</th>
                  <th>{isZh ? '看哪里' : 'Where to Check'}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{isZh ? 'promptSuffix 加简洁约束' : 'promptSuffix: concise'}</td>
                  <td>{isZh ? '输出 token ↓30-50%' : 'Output tokens ↓30-50%'}</td>
                  <td>Token Stats → {isZh ? '回答占比' : 'Answers %'}</td>
                </tr>
                <tr>
                  <td>{isZh ? 'promptSuffix 限制工具' : 'promptSuffix: limit tools'}</td>
                  <td>{isZh ? '工具调用 ↓40-60%' : 'Tool calls ↓40-60%'}</td>
                  <td>{isZh ? '统计 → 工具调用数' : 'Stats → Tool Calls'}</td>
                </tr>
                <tr>
                  <td>{'reasoningEffort ↓'}</td>
                  <td>{isZh ? '思考 token ↓30-50%' : 'Reasoning tokens ↓30-50%'}</td>
                  <td>Token Stats → {isZh ? '思考占比' : 'Thinking %'}</td>
                </tr>
                <tr>
                  <td>{isZh ? '减少注册工具数' : 'Fewer registered tools'}</td>
                  <td>{isZh ? '每次请求系统 token ↓' : 'System tokens per request ↓'}</td>
                  <td>{isZh ? '浏览器 → 工具定义' : 'Browser → Tool Schemas'}</td>
                </tr>
                <tr>
                  <td>{isZh ? 'suffix 限读文件范围' : 'suffix: read less'}</td>
                  <td>{isZh ? '工具结果 token ↓' : 'Tool result tokens ↓'}</td>
                  <td>Timeline → {isZh ? '增量跳涨点' : 'Delta spikes'}</td>
                </tr>
                <tr>
                  <td>{isZh ? '更早开新会话' : 'Start new session sooner'}</td>
                  <td>{isZh ? '避免上下文溢出变蠢' : 'Avoid context overflow degradation'}</td>
                  <td>{isZh ? '当前上下文 → 已用 %' : 'Current Context → Used %'}</td>
                </tr>
              </tbody>
            </table>
          </details>
        </div>

        <TuningText
          label={isZh ? '系统提示词前缀（Agent 身份）' : 'System Prompt Prefix (Agent Identity)'}
          value={prefix}
          draft={draftPrefix}
          placeholder={isZh ? '例：你是 TypeScript 专家，只关注代码质量' : 'e.g. You are a TypeScript expert focused on code quality'}
          disabled={disabled}
          clearLabel={t('field.clear')}
          onChange={setDraftPrefix}
        />
        <TuningText
          label={isZh ? '系统提示词后缀（行为约束）' : 'System Prompt Suffix (Behavior Rules)'}
          value={suffix}
          draft={draftSuffix}
          placeholder={isZh ? '例：回答简洁，工具调用前先说明理由' : 'e.g. Be concise, justify tool calls before making them'}
          disabled={disabled}
          clearLabel={t('field.clear')}
          onChange={setDraftSuffix}
        />

        <div className="lc-tune-actions">
          <button
            type="button"
            className={'lc-tune-save-btn' + (dirty ? ' lc-tune-save-dirty' : '')}
            disabled={disabled || !dirty}
            onClick={save}
          >
            {saved ? (isZh ? '已保存 ✓' : 'Saved ✓') : dirty ? (isZh ? '保存修改' : 'Save Changes') : (isZh ? '无修改' : 'No Changes')}
          </button>
          {dirty ? (
            <button
              type="button"
              className="lc-tune-reset-btn"
              onClick={() => { setDraftPrefix(prefix); setDraftSuffix(suffix); setActivePreset(null) }}
            >
              {isZh ? '撤销' : 'Discard'}
            </button>
          ) : null}
        </div>
      </div>
    )
  }
}
