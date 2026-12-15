import { useState, useMemo, type ReactElement } from 'react'
import type { ContextBreakdown, ContextPressure, Snapshot, TokenUsage } from '../../shared/types'

interface Score {
  key: string
  label: string
  value: number
  max: number
  detail: string
  tip: string
}

interface ReportData {
  data: Snapshot | null
  pressure: ContextPressure | null
  breakdown: ContextBreakdown | null
  usage: TokenUsage | null
}

function clamp(v: number, lo: number, hi: number): number { return Math.max(lo, Math.min(hi, v)) }

function pct(n: number, d: number): number { return d > 0 ? Math.round(n / d * 100) : 0 }

function grade(ratio: number): 'S' | 'A' | 'B' | 'C' | 'D' {
  if (ratio >= 0.9) return 'S'
  if (ratio >= 0.75) return 'A'
  if (ratio >= 0.55) return 'B'
  if (ratio >= 0.35) return 'C'
  return 'D'
}

function gradeColor(g: string): string {
  if (g === 'S') return 'var(--dsw-alias-state-business-primary, #10b981)'
  if (g === 'A') return 'var(--dsw-alias-state-business-primary, #10b981)'
  if (g === 'B') return 'var(--dsw-alias-state-warning, #f59e0b)'
  if (g === 'C') return 'var(--dsw-alias-state-warning, #f59e0b)'
  return 'var(--dsw-alias-state-error, #ef4444)'
}

function computeScores(rd: ReportData, isZh: boolean): Score[] {
  const scores: Score[] = []
  const data = rd.data
  if (!data) return scores

  const u = rd.usage
  if (u) {
    const totalIn = u.uncachedInputTokens + u.cacheReadTokens + u.cacheWriteTokens
    const hitRate = totalIn > 0 ? u.cacheReadTokens / totalIn : 0
    scores.push({
      key: 'cache',
      label: isZh ? '缓存命中' : 'Cache Hit',
      value: Math.round(hitRate * 100),
      max: 100,
      detail: `${pct(u.cacheReadTokens, totalIn)}%`,
      tip: isZh
        ? `缓存读取 ${(u.cacheReadTokens / 1000).toFixed(1)}k / 未缓存 ${(u.uncachedInputTokens / 1000).toFixed(1)}k。>60% 好，>80% 优秀`
        : `Cache read ${(u.cacheReadTokens / 1000).toFixed(1)}k / uncached ${(u.uncachedInputTokens / 1000).toFixed(1)}k. >60% good, >80% great`,
    })
  }

  const p = rd.pressure
  if (p && p.contextWindow && p.contextWindow > 0) {
    const used = p.pressureTokens ?? 0
    const usedPct = pct(used, p.contextWindow)
    const health = clamp(1 - used / p.contextWindow, 0, 1)
    scores.push({
      key: 'context',
      label: isZh ? '上下文余量' : 'Context Headroom',
      value: Math.round(health * 100),
      max: 100,
      detail: `${100 - usedPct}%`,
      tip: isZh
        ? `已用 ${usedPct}%（${(used / 1000).toFixed(0)}k / ${(p.contextWindow / 1000).toFixed(0)}k）。<70% 安全，>85% 该开新会话`
        : `Used ${usedPct}% (${(used / 1000).toFixed(0)}k / ${(p.contextWindow / 1000).toFixed(0)}k). <70% safe, >85% start new session`,
    })
  }

  const gen = (data.generatedReasoning ?? 0) + (data.generatedAnswerTokens ?? 0) + (data.generatedCallTokens ?? 0)
  const reasoning = data.generatedReasoning ?? 0
  const answer = data.generatedAnswerTokens ?? 0
  if (gen > 0) {
    const answerRatio = answer / gen
    scores.push({
      key: 'reasoning',
      label: isZh ? '思考效率' : 'Reasoning Efficiency',
      value: Math.round(clamp(answerRatio * 2, 0, 1) * 100),
      max: 100,
      detail: `${pct(answer, gen)}% → ${isZh ? '回答' : 'answer'}`,
      tip: isZh
        ? `思考 ${(reasoning / 1000).toFixed(1)}k / 回答 ${(answer / 1000).toFixed(1)}k。回答占比 >30% 高效，<15% 过度思考`
        : `Reasoning ${(reasoning / 1000).toFixed(1)}k / answer ${(answer / 1000).toFixed(1)}k. Answer >30% efficient, <15% overthinking`,
    })
  }

  const counts = data.counts
  const timing = data.timing
  if (counts && counts.turns > 0) {
    const toolCalls = data.toolCalls ?? timing?.toolCalls ?? 0
    const callsPerTurn = toolCalls / counts.turns
    const discipline = clamp(1 - (callsPerTurn - 3) / 12, 0, 1)
    scores.push({
      key: 'tools',
      label: isZh ? '工具纪律' : 'Tool Discipline',
      value: Math.round(discipline * 100),
      max: 100,
      detail: `${callsPerTurn.toFixed(1)} / ${isZh ? '轮' : 'turn'}`,
      tip: isZh
        ? `共 ${toolCalls} 次工具调用 / ${counts.turns} 轮。<5 次/轮 正常，>10 次/轮 可能滥用`
        : `${toolCalls} tool calls / ${counts.turns} turns. <5/turn normal, >10/turn likely abuse`,
    })
  }

  if (timing && timing.wallMs > 0) {
    const toolPct = timing.toolsMs / timing.wallMs
    const genPct = timing.genMs / timing.wallMs
    const efficiency = clamp(genPct + (1 - toolPct) * 0.3, 0, 1)
    scores.push({
      key: 'speed',
      label: isZh ? '时间利用' : 'Time Utilization',
      value: Math.round(efficiency * 100),
      max: 100,
      detail: `${isZh ? '生成' : 'gen'} ${pct(timing.genMs, timing.wallMs)}% / ${isZh ? '工具' : 'tools'} ${pct(timing.toolsMs, timing.wallMs)}%`,
      tip: isZh
        ? `总耗时 ${(timing.wallMs / 1000).toFixed(1)}s：生成 ${(timing.genMs / 1000).toFixed(1)}s，工具 ${(timing.toolsMs / 1000).toFixed(1)}s`
        : `Wall ${(timing.wallMs / 1000).toFixed(1)}s: gen ${(timing.genMs / 1000).toFixed(1)}s, tools ${(timing.toolsMs / 1000).toFixed(1)}s`,
    })
  }

  if (counts && counts.compactions > 0) {
    const penalty = clamp(1 - counts.compactions * 0.25, 0, 1)
    scores.push({
      key: 'pacing',
      label: isZh ? '会话节奏' : 'Session Pacing',
      value: Math.round(penalty * 100),
      max: 100,
      detail: `${counts.compactions} ${isZh ? '次压缩' : 'compactions'}`,
      tip: isZh
        ? `上下文已被压缩 ${counts.compactions} 次，模型可能丢失早期信息。0 次最佳，≥3 次该拆任务`
        : `Context compacted ${counts.compactions} times, model may lose early info. 0 is best, ≥3 split the task`,
    })
  }

  return scores
}

function buildExportPrompt(rd: ReportData, scores: Score[], isZh: boolean): string {
  const data = rd.data
  if (!data) return ''
  const lines: string[] = []

  lines.push(isZh ? '# Agent 会话质量分析请求' : '# Agent Session Quality Analysis Request')
  lines.push('')
  lines.push(isZh ? '## 会话数据快照' : '## Session Data Snapshot')
  lines.push('')

  if (data.model) lines.push(`- Model: ${data.model}${data.reasoningEffort ? ` (effort: ${data.reasoningEffort})` : ''}`)
  if (data.contextWindow) lines.push(`- Context window: ${(data.contextWindow / 1000).toFixed(0)}k tokens`)

  const p = rd.pressure
  if (p?.pressureTokens) lines.push(`- Context used: ${(p.pressureTokens / 1000).toFixed(0)}k / ${((p.contextWindow ?? 0) / 1000).toFixed(0)}k (${pct(p.pressureTokens, p.contextWindow ?? 1)}%)`)

  const u = rd.usage
  if (u) {
    lines.push(`- Input tokens: uncached ${(u.uncachedInputTokens / 1000).toFixed(1)}k, cache read ${(u.cacheReadTokens / 1000).toFixed(1)}k, cache write ${(u.cacheWriteTokens / 1000).toFixed(1)}k`)
    lines.push(`- Output tokens: ${(u.outputTokens / 1000).toFixed(1)}k`)
  }

  if (data.generatedReasoning) lines.push(`- Generated reasoning: ${(data.generatedReasoning / 1000).toFixed(1)}k tokens`)
  if (data.generatedAnswerTokens) lines.push(`- Generated answers: ${(data.generatedAnswerTokens / 1000).toFixed(1)}k tokens`)
  if (data.generatedCallTokens) lines.push(`- Generated tool args: ${(data.generatedCallTokens / 1000).toFixed(1)}k tokens`)

  const counts = data.counts
  if (counts) {
    lines.push(`- Turns: ${counts.turns}, Steps: ${counts.steps}`)
    if (counts.compactions > 0) lines.push(`- Compactions: ${counts.compactions}`)
    if (counts.skills) lines.push(`- Skills used: ${counts.skills}`)
  }

  const timing = data.timing
  if (timing) {
    lines.push(`- Wall time: ${(timing.wallMs / 1000).toFixed(1)}s, Gen: ${(timing.genMs / 1000).toFixed(1)}s, Tools: ${(timing.toolsMs / 1000).toFixed(1)}s`)
    lines.push(`- Tool calls: ${timing.toolCalls}`)
  }

  if (data.toolTally) {
    const sorted = Object.entries(data.toolTally).sort((a, b) => b[1] - a[1]).slice(0, 10)
    lines.push(`- Top tools: ${sorted.map(([k, v]) => `${k}(${v})`).join(', ')}`)
  }

  lines.push('')
  lines.push(isZh ? '## 自动评分' : '## Auto Scores')
  lines.push('')
  for (const s of scores) {
    lines.push(`- ${s.label}: ${s.detail} (${s.value}/100) — ${s.tip}`)
  }

  lines.push('')
  lines.push(isZh ? '## 请分析' : '## Please Analyze')
  lines.push('')
  if (isZh) {
    lines.push('基于以上数据，请：')
    lines.push('1. 总体评价这个 Agent 会话的工作质量（S/A/B/C/D）')
    lines.push('2. 指出最大的 3 个短板，按严重程度排序')
    lines.push('3. 每个短板给出具体的优化建议（改什么配置/prompt/行为）')
    lines.push('4. 如果 token 预算只够改一件事，优先改哪个？为什么？')
    lines.push('5. 和你见过的优秀 Agent 会话对比，这个差距在哪？')
  } else {
    lines.push('Based on this data:')
    lines.push('1. Overall quality grade (S/A/B/C/D) for this agent session')
    lines.push('2. Top 3 weaknesses, ranked by severity')
    lines.push('3. Specific optimization suggestions for each (config/prompt/behavior)')
    lines.push('4. If budget allows fixing only one thing, which and why?')
    lines.push('5. Compared to a well-tuned agent session, where is the biggest gap?')
  }

  return lines.join('\n')
}

export interface ReportCardProps {
  data: Snapshot | null
  pressure: ContextPressure | null
  breakdown: ContextBreakdown | null
  usage: TokenUsage | null
  locale?: string
}

export function makeReportCard(): (props: ReportCardProps) => ReactElement | null {
  return function ReportCard(props: ReportCardProps): ReactElement | null {
    const { data, pressure, breakdown, usage } = props
    const isZh = (props.locale ?? 'en').startsWith('zh')
    const [expanded, setExpanded] = useState(false)
    const [copied, setCopied] = useState(false)

    const rd: ReportData = { data, pressure, breakdown, usage }
    const scores = useMemo(() => computeScores(rd, isZh), [data, pressure, breakdown, usage, isZh])

    if (!data || !data.ok) return null

    if (scores.length === 0) return null

    const avg = scores.reduce((s, c) => s + c.value / c.max, 0) / scores.length
    const overall = grade(avg)

    const doExport = (): void => {
      const text = buildExportPrompt(rd, scores, isZh)
      void navigator.clipboard.writeText(text).then(() => {
        setCopied(true)
        setTimeout(() => { setCopied(false) }, 2000)
      })
    }

    return (
      <div className="lc-report-card">
        <div className="lc-card-title" style={{ cursor: 'pointer' }} onClick={() => { setExpanded(!expanded) }}>
          <span className="lc-card-title-text">
            {isZh ? '质量报告' : 'Quality Report'}
          </span>
          <span className="lc-report-overall" style={{ color: gradeColor(overall) }}>
            {overall}
          </span>
          <span className="lc-card-sub">
            {expanded ? '▲' : '▼'}
          </span>
        </div>

        {expanded ? (
          <div className="lc-report-body">
            <div className="lc-report-scores">
              {scores.map((s) => {
                const ratio = s.value / s.max
                const g = grade(ratio)
                return (
                  <div key={s.key} className="lc-report-row" title={s.tip}>
                    <span className="lc-report-label">{s.label}</span>
                    <div className="lc-report-bar">
                      <div
                        className="lc-report-fill"
                        style={{ width: `${Math.round(ratio * 100)}%`, background: gradeColor(g) }}
                      />
                    </div>
                    <span className="lc-report-grade" style={{ color: gradeColor(g) }}>{g}</span>
                    <span className="lc-report-detail">{s.detail}</span>
                  </div>
                )
              })}
            </div>

            <div className="lc-report-actions">
              <button
                type="button"
                className="lc-report-export-btn"
                onClick={doExport}
              >
                {copied
                  ? (isZh ? '已复制 ✓' : 'Copied ✓')
                  : (isZh ? '导出分析 Prompt → 剪贴板' : 'Export Analysis Prompt → Clipboard')}
              </button>
              <span className="lc-report-export-hint">
                {isZh ? '粘贴到不同模型会话中获取多角度分析' : 'Paste into different model sessions for multi-perspective analysis'}
              </span>
            </div>
          </div>
        ) : null}
      </div>
    )
  }
}
