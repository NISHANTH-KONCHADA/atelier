import { useEffect, useState, type PointerEvent, type RefObject } from 'react'
import type { AppInfo } from '../../shared/types'
import { api } from '../api'

const MAX_TILT_DEGREES = 5
const SECTION_LINE = 0.45
let info: Promise<AppInfo> | null = null

export const prefersStillness = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export interface Site {
  hosted: boolean
  needsSignIn: boolean
}

const LOCAL_SITE: Site = { hosted: false, needsSignIn: false }

export function useSite(): Site {
  const [site, setSite] = useState(LOCAL_SITE)

  useEffect(() => {
    let live = true
    info ??= api.info()
    info.then(
      (loaded) => live && setSite({ hosted: loaded.accounts, needsSignIn: loaded.accounts && loaded.user === null }),
      () => {
        info = null
      },
    )
    return () => {
      live = false
    }
  }, [])

  return site
}

export function useReveal(): void {
  useEffect(() => {
    const targets = document.querySelectorAll('[data-reveal]')
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    targets.forEach((target) => observer.observe(target))
    return () => observer.disconnect()
  }, [])
}

export function useTilt(stage: RefObject<HTMLElement | null>, subject: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const area = stage.current
    const target = subject.current
    if (!area || !target || prefersStillness()) return
    let frame = 0
    const tilt = (event: globalThis.PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const box = area.getBoundingClientRect()
        const x = (event.clientX - box.left) / box.width - 0.5
        const y = (event.clientY - box.top) / box.height - 0.5
        target.style.setProperty('--tilt-x', `${(-y * MAX_TILT_DEGREES).toFixed(2)}deg`)
        target.style.setProperty('--tilt-y', `${(x * MAX_TILT_DEGREES).toFixed(2)}deg`)
      })
    }
    const rest = () => {
      cancelAnimationFrame(frame)
      target.style.setProperty('--tilt-x', '0deg')
      target.style.setProperty('--tilt-y', '0deg')
    }
    area.addEventListener('pointermove', tilt)
    area.addEventListener('pointerleave', rest)
    return () => {
      cancelAnimationFrame(frame)
      area.removeEventListener('pointermove', tilt)
      area.removeEventListener('pointerleave', rest)
    }
  }, [stage, subject])
}

export function trackSpotlight(event: PointerEvent<HTMLElement>): void {
  const card = (event.target as HTMLElement).closest<HTMLElement>('.card')
  if (!card) return
  const box = card.getBoundingClientRect()
  card.style.setProperty('--spot-x', `${event.clientX - box.left}px`)
  card.style.setProperty('--spot-y', `${event.clientY - box.top}px`)
}

export function useActiveSection<T extends string>(ids: readonly T[]): T | null {
  const [active, setActive] = useState<T | null>(null)

  useEffect(() => {
    let frame = 0
    const measure = () => {
      const line = window.innerHeight * SECTION_LINE
      const reached = ids.filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= line)
      setActive(reached.at(-1) ?? null)
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [ids])

  return active
}

export function useHashScroll(): void {
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (id) document.getElementById(id)?.scrollIntoView()
  }, [])
}
