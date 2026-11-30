import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'

// In a browser (npm run web) the website's own effect works as it is: the browser takes pictures
// of both pages and the new one is cut out by a growing circle, with a ring of mustard between.

export type Point = { x: number; y: number }

const STYLE = `
@property --wipe-now { syntax: '<length>'; inherits: true; initial-value: 0px; }
::view-transition-image-pair(root) { background: var(--wipe-ink); animation: language-ink 0.85s cubic-bezier(0.65, 0, 0.35, 1) both; }
::view-transition-old(root), ::view-transition-new(root) { animation: none; mix-blend-mode: normal; }
::view-transition-old(root) { mask-image: radial-gradient(circle at var(--wipe-x) var(--wipe-y), transparent var(--wipe-now), #000 calc(var(--wipe-now) + 1px)); }
::view-transition-new(root) { clip-path: circle(max(0px, calc(var(--wipe-now) - 14px)) at var(--wipe-x) var(--wipe-y)); }
@keyframes language-ink { from { --wipe-now: 0px; } to { --wipe-now: calc(var(--wipe-r) + 14px); } }`

export function useInkWipe(color: string) {
  const wipe = (from: Point, apply: () => void) => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (calm || typeof document.startViewTransition !== 'function') {
      apply()
      return
    }
    if (!document.getElementById('ink-wipe')) {
      const style = document.createElement('style')
      style.id = 'ink-wipe'
      style.textContent = STYLE
      document.head.append(style)
    }
    const radius = Math.hypot(Math.max(from.x, window.innerWidth - from.x), Math.max(from.y, window.innerHeight - from.y))
    const root = document.documentElement.style
    root.setProperty('--wipe-ink', color)
    root.setProperty('--wipe-x', `${from.x}px`)
    root.setProperty('--wipe-y', `${from.y}px`)
    root.setProperty('--wipe-r', `${radius}px`)
    document.startViewTransition(() => flushSync(apply))
  }
  const draw = (page: ReactNode) => page
  return { wipe, draw }
}
