import { useEffect, useState } from 'react'
import type { BriefNodeFacts, BriefRowFacts } from '../../shared/brief'
import type { ViewKit } from '../viewkit'
import type { ConversationNodeLike } from '../seats'
import { callPreviewsOf, callSummaryOf } from '../callSummary'
import { CAT_COLOR } from '../categories'
import { answerTextOf, reasoningTextOf } from '../conversationText'
import { formLabelOf } from '../labels'
import { readPanelBriefs } from '../panelSeries'
import type { TipBriefLine } from './tip'
import { watchPanelRead } from './panelRead'

const PREVIEW_MAX = 240

interface BriefState {
  sessionId: string
  headSeq: number
  rows: BriefRowFacts[]
}

export interface PanelBriefState {
  row: BriefRowFacts | null
  loading: boolean
}

export function usePanelBrief(sessionId: string, headSeq: number | null, wantedSeq: number | null): PanelBriefState {
  const [state, setState] = useState<BriefState | null>(null)
  const [loading, setLoading] = useState(false)
  const current = state?.sessionId === sessionId ? state : null
  const row = current?.rows.find(entry => entry.seq === wantedSeq) ?? null
  const needs = wantedSeq !== null && row === null && current?.headSeq !== headSeq
  useEffect(() => {
    if (!needs || sessionId === '' || headSeq === null) {
      setLoading(false)
      return
    }
    setLoading(true)
    return watchPanelRead(signal => readPanelBriefs(sessionId, signal), (rows) => {
      if (rows !== null) setState({ sessionId, headSeq, rows })
      setLoading(false)
    })
  }, [needs, sessionId, headSeq])
  return { row, loading }
}

function briefInputLine(
  node: BriefNodeFacts,
  conv: ConversationNodeLike | undefined,
  t: ViewKit['t'],
  workspace?: string,
): TipBriefLine | null {
  const summary = callSummaryOf(conv, workspace)
  const tag = node.tag ?? (node.form === undefined ? undefined : formLabelOf(t, node.form))
  const text = node.cat === 'tool' ? (summary ?? node.text ?? '') : (node.text ?? summary ?? '')
  if ((tag === undefined || tag === '') && text === '') return null
  return { color: CAT_COLOR[node.cat], ...(tag === undefined || tag === '' ? {} : { tag }), text }
}

function clipPreview(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (flat.length <= PREVIEW_MAX) return flat
  const cut = flat.slice(0, PREVIEW_MAX)
  const last = cut.charCodeAt(cut.length - 1)
  const safe = last >= 0xD800 && last <= 0xDBFF ? cut.slice(0, -1) : cut
  return `${safe.trimEnd()}…`
}

function callLineOf(conv: ConversationNodeLike | undefined, workspace?: string): string {
  return callPreviewsOf(conv, workspace)
    .map(call => call.summary === null ? call.name : `${call.name} · ${call.summary}`)
    .join(' › ')
}

export function briefTipRowsOf(
  row: BriefRowFacts,
  convOf: (seq: number) => ConversationNodeLike | undefined,
  t: ViewKit['t'],
  workspace?: string,
): TipBriefLine[] {
  const lines: TipBriefLine[] = []
  const opener = row.opener
  if (opener !== undefined && opener.text !== undefined && opener.text !== '') {
    lines.push({ color: CAT_COLOR.user, tag: t('brief.turn'), text: opener.text })
  }
  const inputs = row.inputs
    .map(node => briefInputLine(node, convOf(node.seq), t, workspace))
    .filter((line): line is TipBriefLine => line !== null)
  if (row.hiddenInputs !== undefined && inputs.length > 0) {
    inputs[inputs.length - 1] = { ...inputs[inputs.length - 1], more: t('brief.more', { n: row.hiddenInputs }) }
  }
  lines.push(...inputs)
  const response = row.response
  if (response !== undefined) {
    const conv = convOf(response.seq)
    const thinking = clipPreview(reasoningTextOf(conv))
    if (thinking !== '') lines.push({ color: CAT_COLOR.assistant, tag: t('brief.think'), text: thinking, wrap: true })
    const reply = clipPreview(answerTextOf(conv)) || clipPreview(response.text ?? '')
    if (reply !== '') lines.push({ color: CAT_COLOR.assistant, tag: t('brief.reply'), text: reply, wrap: true })
    const calls = clipPreview(callLineOf(conv, workspace)) || clipPreview(response.tag ?? '')
    if (calls !== '') lines.push({ color: CAT_COLOR.assistant, tag: t('brief.call'), text: calls, wrap: true })
  }
  return lines
}
