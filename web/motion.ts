import type { PointerEvent } from 'react'

export function positionGlow(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse' || !matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return
  const element = event.currentTarget
  const { width, height, left, top } = element.getBoundingClientRect()
  const x = Math.max(0, Math.min(1, (event.clientX - left) / width))
  const y = Math.max(0, Math.min(1, (event.clientY - top) / height))
  element.style.setProperty('--pointer-x', (x * 100).toFixed(1) + '%')
  element.style.setProperty('--pointer-y', (y * 100).toFixed(1) + '%')
  element.style.setProperty('--tilt-x', ((0.5 - y) * 4).toFixed(2) + 'deg')
  element.style.setProperty('--tilt-y', ((x - 0.5) * 4).toFixed(2) + 'deg')
  element.style.setProperty('--icon-shift', ((x - 0.5) * 4).toFixed(2) + 'px')
}

export function clearGlow(event: PointerEvent<HTMLElement>) {
  const { style } = event.currentTarget
  for (const property of ['--pointer-x', '--pointer-y', '--tilt-x', '--tilt-y', '--icon-shift']) {
    style.removeProperty(property)
  }
}
