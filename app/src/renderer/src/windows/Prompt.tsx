import { ActionTooltip } from '../components/ActionTooltip'
import { useEffect, useState, type Ref } from 'react'
import { X } from '../components/Icons'
import type { PromptAction, PromptView } from '../../../shared/types'
import { t } from '../../../shared/i18n'
import { eventTimeRange } from '../../../shared/dates'
import { AppIcon } from '../components/Logo'
import { colouredAppIcon } from '../../../shared/appIcon'
import { useAppIcon } from '../appIcon'
import { reportRendererError } from '../rendererErrors'

/** The small card stays mounted when a calendar reminder becomes a live-call offer. */
export function Prompt() {
  const [view, setView] = useState<PromptView | null>(null)
  useEffect(() => {
    let changed = false
    const off = window.yogurt.prompt.onState(next => { changed = true; setView(next) })
    void window.yogurt.prompt.state().then(initial => { if (!changed) setView(initial) })
    return () => { changed = true; off() }
  }, [])
  if (!view) return <div className="h-full bg-bg" />
  // Measure on a new reminder or language, independently of the clock ticking inside the card.
  const measure = (card: HTMLDivElement | null) => {
    if (!card || view.kind === 'stop') return
    try {
      window.yogurt.prompt.size(view.key, view.kind === 'reminder' ? reminderWidth(card) : undefined)
    } catch (error) {
      // Leave the reminder usable at full width if it cannot be measured.
      reportRendererError(error)
    }
  }
  const act = (action: PromptAction) => window.yogurt.prompt.act(action, view.kind === 'reminder' ? view.key : undefined)
  return <PromptCard ref={measure} view={view} onAction={act} />
}

/** "in 3m" before the start, "Now" for the first three minutes, then "3m ago" until the reminder closes. */
export function reminderTime(start: number, now: number): string {
  if (now < start) return t('in {count}m', { count: Math.ceil((start - now) / 60_000) })
  const late = Math.floor((now - start) / 60_000)
  return late < 3 ? t('Now') : t('{count}m ago', { count: late })
}

/** Allow for the widest clock label so the card stays still as the meeting starts. */
function reminderWidth(card: HTMLElement): number {
  const sample = card.cloneNode(true) as HTMLElement
  sample.style.cssText = 'position:absolute;visibility:hidden;width:max-content'
  const time = sample.querySelector('.call-prompt-title')!
  // The countdown and elapsed minutes use single, tabular digits.
  for (const label of [t('in {count}m', { count: 3 }), t('Now'), t('{count}m ago', { count: 3 })]) {
    const row = time.cloneNode(true) as HTMLElement
    row.querySelector('[role=timer]')!.textContent = label
    time.after(row)
  }
  card.after(sample)
  try { return sample.getBoundingClientRect().width }
  finally { sample.remove() }
}

export function PromptCard({ view, onAction, ref }: { view: PromptView; onAction(action: PromptAction): void; ref?: Ref<HTMLDivElement> }) {
  const [pinned, setPinned] = useState(false)
  const [now, setNow] = useState(Date.now)
  const start = view.kind === 'start', reminder = view.kind === 'reminder'
  const [fromReminder] = useState(reminder)
  const reminderKey = reminder ? view.key : undefined
  const pin = () => {
    setPinned(true)
  }
  // the start card stays until it is answered or the call ends: a timed one was gone before the Meet lobby was through
  useEffect(() => {
    if (reminderKey === undefined) return
    setPinned(false)
    setNow(Date.now())
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [reminderKey])

  const name = view.title || (start && view.app ? t('{app} call', { app: view.app }) : t('Meeting'))
  // Beside a green or red icon the purple countdown and time read as a second, stray colour: they go neutral.
  const plain = colouredAppIcon(useAppIcon())
  return (
    <div ref={ref} data-testid="prompt" data-kind={view.kind} data-from-reminder={fromReminder} data-paused={pinned} data-plain={plain || undefined} className="call-prompt"
      onPointerEnter={pin} onFocusCapture={pin}>
      <div className="call-prompt-heading">
        <AppIcon className="call-prompt-icon" />
        <div className="min-w-0 flex-1">
          <p data-testid="prompt-heading" className="call-prompt-label" title={reminder ? name : undefined}>{reminder ? name : start ? t('Take notes?') : t('Stop recording?')}</p>
          {reminder ? <p data-testid="prompt-time" className="call-prompt-title" title={eventTimeRange(view.start, view.end)}>
            <span className="call-prompt-relative" role="timer" aria-live="off">{reminderTime(view.start, now)}</span>
            {' · '}{eventTimeRange(view.start, view.end)}
          </p> : <p data-testid="prompt-title" className="call-prompt-title" title={view.title || name}>{name}</p>}
        </div>
      </div>
      <div className="call-prompt-actions">
        {reminder ? <>
          <button data-testid="prompt-join-record" className="workspace-button" onClick={() => onAction('join-record')}>
            {t('Join and record')}
          </button>
          <button data-testid="prompt-not-now" className="workspace-button" onClick={() => onAction('close')}>
            {t('Not now')}
          </button>
        </> : start ? (
          <button data-testid="prompt-take-notes" className="workspace-button" onClick={() => onAction('take-notes')}>
            {t('Start recording')}
          </button>
        ) : (
          <>
            <button data-testid="prompt-keep-going" className="workspace-button" onClick={() => onAction('keep-going')}>
              {t('Keep going')}
            </button>
            <button data-testid="prompt-stop" className="workspace-button primary" onClick={() => onAction('stop')}>
              {t('Stop')}
            </button>
          </>
        )}
      </div>
      {!reminder && <ActionTooltip><button data-testid={start ? 'prompt-close' : 'prompt-dismiss-stop'} aria-label={t(start ? 'Not now' : 'Close')} className="ghost-btn workspace-icon" onClick={() => onAction('close')}>
        <X size={16} aria-hidden="true" />
      </button></ActionTooltip>}
    </div>
  )
}
