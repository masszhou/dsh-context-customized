import { useEffect, useState } from 'react'
import { retentionOf } from '../retention'
import type { FetchMissState } from './fetchOnMiss'

interface MissStore<T> {
  scope: string
  fetcher: ((key: number) => Promise<T | null>) | undefined
  values: Map<number, T>
  state: FetchMissState
}

const RETRY_LIMIT = 3
const RETRY_MS = 1000

function trimValues<T>(values: Map<number, T>, required: readonly number[]): void {
  const keep = new Set(required)
  for (const key of values.keys()) {
    if (values.size <= retentionOf('contentMissValues').maxEntries) return
    if (!keep.has(key)) values.delete(key)
  }
}

export function useFetchManyOnMiss<T>(
  keys: readonly number[],
  fetcher: ((key: number) => Promise<T | null>) | undefined,
  warn: string,
  scope?: string,
): { values: Map<number, T>; state: FetchMissState; retry: () => void } {
  const scopeKey = scope ?? ''
  const signature = keys.join(',')
  const [store, setStore] = useState<MissStore<T>>(() => ({ scope: scopeKey, fetcher, values: new Map(), state: 'idle' }))
  if (store.scope !== scopeKey || store.fetcher !== fetcher) {
    setStore({ scope: scopeKey, fetcher, values: new Map(), state: 'idle' })
  }
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    setStore((prev) => {
      const values = new Map(prev.values)
      trimValues(values, keys)
      return values.size === prev.values.size ? prev : { ...prev, values }
    })
  }, [scopeKey, signature])
  useEffect(() => {
    if (store.state === 'loading') return
    const ttl = retentionOf('contentMissValues').ttlMs as number
    const timer = setTimeout(() => {
      const required = new Set(keys)
      setStore(prev => ({ ...prev, values: new Map([...prev.values].filter(([key]) => required.has(key))) }))
      setAttempt(current => current + 1)
    }, ttl)
    return () => { clearTimeout(timer) }
  }, [scopeKey, signature, attempt, store.state])
  useEffect(() => {
    const missing = keys.filter(key => !store.values.has(key))
    if (fetcher === undefined || missing.length === 0) {
      setStore(prev => prev.state === 'idle' ? prev : { ...prev, state: 'idle' })
      return
    }
    let live = true
    let timer: ReturnType<typeof setTimeout> | null = null
    let absent = false
    const read = async (pending: number[], round: number): Promise<void> => {
      const failed: number[] = []
      for (const key of pending) {
        try {
          const value = await fetcher(key)
          if (!live) return
          if (value === null) {
            absent = true
            continue
          }
          setStore((prev) => {
            const values = new Map(prev.values)
            values.set(key, value)
            trimValues(values, keys)
            return { ...prev, values }
          })
        } catch (error: unknown) {
          if (!live) return
          console.warn(warn, error)
          failed.push(key)
        }
      }
      if (failed.length > 0 && round < RETRY_LIMIT) {
        timer = setTimeout(() => { void read(failed, round + 1) }, RETRY_MS * 2 ** round)
        return
      }
      setStore(prev => ({ ...prev, state: failed.length > 0 ? 'failed' : absent ? 'absent' : 'idle' }))
    }
    setStore(prev => ({ ...prev, state: 'loading' }))
    void read(missing, 0)
    return () => {
      live = false
      if (timer !== null) clearTimeout(timer)
    }
  }, [fetcher, scopeKey, signature, attempt])
  return {
    values: store.values,
    state: store.state,
    retry: () => {
      setStore(prev => ({ ...prev, state: 'loading' }))
      setAttempt(current => current + 1)
    },
  }
}
