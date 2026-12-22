import { useEffect, useRef, useState, useSyncExternalStore, type ReactElement } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { Prompt, PromptCard } from '../src/renderer/src/windows/Prompt'
import { applyAppIcon } from '../src/renderer/src/appIcon'
import type { PromptAction, PromptView } from '../src/shared/types'

vi.mock('react', async original => ({ ...await original<typeof import('react')>(), useEffect: vi.fn(), useRef: vi.fn(), useState: vi.fn(), useSyncExternalStore: vi.fn() }))
afterEach(() => { vi.resetAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); applyAppIcon('dynamic') })

// The component's actual hooks and handlers, with a deterministic clock and no browser or native window.
function hooks() {
  vi.useFakeTimers(); vi.setSystemTime(0)
  let cursor = 0, effects: Array<() => void> = []
  const slots: any[] = []
  vi.mocked(useState).mockImplementation((initial?: any) => {
    const at = cursor++
    if (!(at in slots)) slots[at] = typeof initial === 'function' ? initial() : initial
    return [slots[at], (next: any) => { slots[at] = typeof next === 'function' ? next(slots[at]) : next }] as any
  })
  vi.mocked(useRef).mockImplementation(initial => slots[cursor++] ??= { current: initial })
  // a store outside React: each render reads what it holds now
  vi.mocked(useSyncExternalStore).mockImplementation((_subscribe, read) => read())
  vi.mocked(useEffect).mockImplementation((fn, deps) => {
    const at = cursor++, old = slots[at]
    if (!old || deps?.some((v, i) => !Object.is(v, old.deps[i]))) effects.push(() => {
      old?.cleanup?.(); slots[at] = { deps, cleanup: fn() }
    })
  })
  return {
    render<T>(fn: () => T) { cursor = 0; effects = []; const tree = fn(); effects.forEach(effect => effect()); return tree },
    unmount() { slots.forEach(slot => slot?.cleanup?.()) },
  }
}
const start: PromptView = { kind: 'start', key: 'call', app: 'Zoom', title: 'Standup' }
const reminder: PromptView = { kind: 'reminder', key: 'event', title: 'Standup', start: 180_000, end: 3_180_000 }
function find(tree: any, testid: string): ReactElement<any> | undefined {
  if (!tree || typeof tree !== 'object') return
  if (tree.props?.['data-testid'] === testid) return tree
  for (const child of [tree.props?.children].flat(Infinity)) { const found = find(child, testid); if (found) return found }
}

it('the offer stays until it is answered, however long that takes', () => {
  const h = hooks(), onAction = vi.fn()
  h.render(() => PromptCard({ view: start, onAction }))
  vi.advanceTimersByTime(10 * 60_000)
  const tree = h.render(() => PromptCard({ view: { ...start }, onAction }))
  expect(find(tree, 'prompt-countdown')).toBeUndefined()
  expect(onAction).not.toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(0)
  find(tree, 'prompt-close')!.props.onClick()
  expect(onAction).toHaveBeenCalledExactlyOnceWith('close')
  h.unmount()
})

it('the reminder remains through 3m, 2m, 1m and Now, including during hover or focus', () => {
  const h = hooks(), onAction = vi.fn()
  for (const [minute, label] of ['in 3m', 'in 2m', 'in 1m', 'Now'].entries()) {
    if (minute) vi.advanceTimersByTime(60_000)
    const tree = h.render(() => PromptCard({ view: reminder, onAction }))
    tree.props.onPointerEnter(); tree.props.onFocusCapture()
    expect(find(tree, 'prompt-time')!.props.children[0].props.children).toBe(label)
    expect(find(tree, 'prompt-countdown')).toBeUndefined()
  }
  expect(onAction).not.toHaveBeenCalled()
  h.unmount()
  expect(vi.getTimerCount()).toBe(0)
})

it('a reminder that becomes Take notes? in place stays open too', () => {
  const h = hooks(), onAction = vi.fn()
  h.render(() => PromptCard({ view: reminder, onAction }))
  vi.advanceTimersByTime(180_000)
  const tree = h.render(() => PromptCard({ view: start, onAction }))
  expect(find(tree, 'prompt-title')!.props.children).toBe('Standup')
  vi.advanceTimersByTime(60_000)
  expect(onAction).not.toHaveBeenCalled()
  h.unmount()
})

it.each([['Zoom', 'Zoom call'], [null, 'Meeting']] as const)('keeps the %s fallback without a calendar title', (app, name) => {
  const h = hooks()
  const tree = h.render(() => PromptCard({ view: { ...start, app, title: '' }, onAction: vi.fn() }))
  expect(find(tree, 'prompt-title')!.props.children).toBe(name)
  h.unmount()
})

it.each([['ribbon', true], ['sprout', true], ['dynamic', undefined], ['tiers', undefined]] as const)('with the %s icon picked, the card is marked plain: %s', (icon, plain) => {
  const h = hooks()
  applyAppIcon(icon)
  expect(h.render(() => PromptCard({ view: reminder, onAction: vi.fn() })).props['data-plain']).toBe(plain)
  h.unmount()
})

it('uses the right actions and clears timers on unmount', () => {
  const h = hooks(), onAction = vi.fn<(action: PromptAction) => void>()
  const tree = h.render(() => PromptCard({ view: reminder, onAction }))
  find(tree, 'prompt-join-record')!.props.onClick()
  find(tree, 'prompt-not-now')!.props.onClick()
  expect(onAction.mock.calls).toEqual([['join-record'], ['close']])
  h.render(() => PromptCard({ view: start, onAction }))
  h.unmount(); vi.advanceTimersByTime(60_000)
  expect(onAction).toHaveBeenCalledTimes(2)
})

it('a late initial IPC snapshot cannot overwrite the live in-place handoff', async () => {
  const h = hooks()
  let resolve!: (view: PromptView) => void, publish!: (view: PromptView) => void
  const off = vi.fn()
  vi.stubGlobal('window', { yogurt: { prompt: { state: () => new Promise<PromptView>(done => { resolve = done }), onState: (cb: typeof publish) => { publish = cb; return off } } } })
  h.render(Prompt)
  publish(start); resolve(reminder); await Promise.resolve()
  expect(h.render(Prompt).props.view).toEqual(start)
  h.unmount(); expect(off).toHaveBeenCalledOnce()
})
