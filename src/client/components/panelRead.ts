export function watchPanelRead<T>(
  read: (signal: AbortSignal) => Promise<T | null>,
  publish: (result: T | null) => void,
): () => void {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  let failures = 0
  const load = async (): Promise<void> => {
    const value = await read(controller.signal).catch(() => null)
    if (controller.signal.aborted) return
    if (value !== null) {
      publish(value)
      return
    }
    failures++
    if (failures === 3) publish(null)
    timer = setTimeout(() => { void load() }, failures < 3 ? 300 : 5000)
  }
  void load()
  return () => {
    controller.abort()
    clearTimeout(timer)
  }
}
