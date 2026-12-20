export interface FoldJournalDrain {
  ids: string[] | null
  cachedIds: string[] | null
}

const FOLDED_IDS_MAX = 4096

export function makeFoldJournal(): {
  note: (id: string, cached?: boolean) => void
  drain: () => FoldJournalDrain
} {
  let idsOverflow = false
  const ids = new Set<string>()
  const cachedIds = new Set<string>()
  return {
    note(id: string, cached = false): void {
      if (idsOverflow) return
      ids.add(id)
      if (ids.size > FOLDED_IDS_MAX) {
        ids.clear()
        idsOverflow = true
      }
      if (cached) cachedIds.add(id)
    },
    drain(): FoldJournalDrain {
      const drainedIds = idsOverflow ? null : [...ids]
      const drainedCachedIds = idsOverflow ? null : [...cachedIds]
      ids.clear()
      cachedIds.clear()
      idsOverflow = false
      return { ids: drainedIds, cachedIds: drainedCachedIds }
    },
  }
}
