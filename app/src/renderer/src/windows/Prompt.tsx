import { useEffect, useState } from 'react'
import { X } from '../components/Icons'
import type { PromptView } from '../../../shared/types'
import { t } from '../../../shared/i18n'
import { AppIcon } from '../components/Logo'

/** The small card that offers to take notes when a call starts, and asks whether to stop when it ends. */
export function Prompt() {
  const [view, setView] = useState<PromptView | null>(null)
  useEffect(() => { void window.yogurt.prompt.state().then(setView) }, [])
  if (!view) return <div className="h-full bg-bg" />

  // the start card stays until it is answered or the call ends: a timed one was gone before the Meet lobby was through
  const start = view.kind === 'start'
  const name = start && view.app ? t('{app} call', { app: view.app }) : view.title || t('Meeting')
  return (
    <div data-testid="prompt" data-kind={view.kind} className="call-prompt">
      <div className="call-prompt-heading">
        <AppIcon className="call-prompt-icon" />
        <div className="min-w-0 flex-1">
          <p data-testid="prompt-heading" className="call-prompt-label">{start ? t('Take notes?') : t('Stop recording?')}</p>
          <p data-testid="prompt-title" className="call-prompt-title" title={view.title || name}>{name}</p>
        </div>
      </div>
      <div className="call-prompt-actions">
        {start ? (
          <button data-testid="prompt-take-notes" className="workspace-button" onClick={() => window.yogurt.prompt.act('take-notes')}>
            {t('Start recording')}
          </button>
        ) : (
          <>
            <button data-testid="prompt-keep-going" className="workspace-button" onClick={() => window.yogurt.prompt.act('keep-going')}>
              {t('Keep going')}
            </button>
            <button data-testid="prompt-stop" className="workspace-button primary" onClick={() => window.yogurt.prompt.act('stop')}>
              {t('Stop')}
            </button>
          </>
        )}
      </div>
      <button data-testid={start ? 'prompt-close' : 'prompt-dismiss-stop'} aria-label={t(start ? 'Not now' : 'Close')} title={start ? undefined : t('Close')} className="ghost-btn workspace-icon" onClick={() => window.yogurt.prompt.act('close')}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  )
}
