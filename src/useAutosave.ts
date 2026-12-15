import { useCallback, useEffect, useRef } from 'react'

const SAVE_DELAY_MS = 900

export function useAutosave(persist: (text: string, keepalive: boolean) => Promise<unknown>) {
  const text = useRef('')
  const dirty = useRef(false)
  const timer = useRef(0)

  const save = useCallback(
    async (keepalive = false): Promise<boolean> => {
      window.clearTimeout(timer.current)
      if (dirty.current) {
        dirty.current = false
        try {
          await persist(text.current, keepalive)
        } catch (error) {
          dirty.current = true
          throw error
        }
      }
      return !dirty.current
    },
    [persist],
  )

  const edit = useCallback((value: string, onIdle: () => void) => {
    text.current = value
    dirty.current = true
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(onIdle, SAVE_DELAY_MS)
  }, [])

  useEffect(() => {
    const flushOnExit = () => void save(true).catch(() => {})
    window.addEventListener('pagehide', flushOnExit)
    return () => {
      window.removeEventListener('pagehide', flushOnExit)
      void save().catch(() => {})
    }
  }, [save])

  return { save, edit }
}
