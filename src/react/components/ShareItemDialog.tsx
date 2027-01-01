import { useEffect, useId, useRef, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import '../../styles/share-dialog.css';
import { useShareItem } from '../adapters/reader/useShareItem';
import { SHARE_NOTE_MAX_LENGTH } from '../domain/inbox';
import { trapFocus } from '../platform/focusTrap';
import type { FeedItem } from '../types';
import { CheckIcon } from './Icons';

const NOTE_COUNTER_THRESHOLD = 100;

export function ShareItemDialog({ item, onClose }: { item: FeedItem; onClose: () => void }) {
  const { t } = useTranslation();
  const id = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const recipientRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const {
    recipient, recipientId, recipientErrorKey, note, noteLength, isNoteTooLong,
    status, errorKey, setRecipient, setNote, send,
  } = useShareItem(item.id);
  const isSending = status === 'sending';
  const isSent = status === 'success';
  const isNoteCounterVisible = SHARE_NOTE_MAX_LENGTH - noteLength < NOTE_COUNTER_THRESHOLD;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    recipientRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (returnFocus?.isConnected) returnFocus.focus();
    };
  }, []);

  // Disabling the focused control drops focus to the page, out of reach of the dialog keys.
  useEffect(() => {
    if (status === 'sending') dialogRef.current?.focus();
    if (status === 'success') doneRef.current?.focus();
    if (status === 'error') recipientRef.current?.focus();
  }, [status]);

  // The outcome of a request in flight stays visible.
  function close() {
    if (!isSending) onClose();
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (recipientErrorKey) recipientRef.current?.focus();
    void send();
  }

  return (
    <div
      ref={dialogRef}
      className="share-dialog"
      role="dialog"
      tabIndex={-1}
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          close();
          return;
        }
        trapFocus(event, dialogRef.current);
      }}
    >
      <button className="ui-dialog__backdrop share-dialog__backdrop" type="button" tabIndex={-1} aria-label={t('share.close')} onClick={close} />
      <section className="ui-dialog share-dialog__sheet">
        <h2 id={`${id}-title`} className="ui-dialog__title">{t('share.title')}</h2>
        <p className="share-dialog__item">{item.title || item.link}</p>
        {isSent ? (
          <>
            <p className="share-dialog__sent ui-check-label" role="status">
              <CheckIcon size={18} strokeWidth={2.3} />{t('share.sent', { id: recipientId })}
            </p>
            <div className="ui-dialog__actions">
              <button ref={doneRef} type="button" className="ui-primary-button" onClick={onClose}>{t('share.done')}</button>
            </div>
          </>
        ) : (
          <form className="share-dialog__form" onSubmit={onSubmit} noValidate>
            <div className={`field${recipientErrorKey ? ' field--invalid' : ''}`}>
              <label className="field__label" htmlFor={`${id}-recipient`}>{t('share.recipient')}</label>
              <input
                ref={recipientRef}
                id={`${id}-recipient`}
                className="field__control"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="42"
                value={recipient}
                disabled={isSending}
                required
                aria-invalid={recipientErrorKey ? 'true' : undefined}
                aria-describedby={`${id}-recipient-help`}
                onChange={(event) => setRecipient(event.target.value)}
              />
              <p id={`${id}-recipient-help`} className={recipientErrorKey ? 'field__error' : 'field__hint'} role={recipientErrorKey ? 'alert' : undefined}>
                {t(recipientErrorKey || 'share.recipientHint')}
              </p>
            </div>
            <div className={`field${isNoteTooLong ? ' field--invalid' : ''}`}>
              <label className="field__label" htmlFor={`${id}-note`}>{t('share.note')}</label>
              <textarea
                id={`${id}-note`}
                className="field__control"
                rows={3}
                placeholder={t('share.notePlaceholder')}
                value={note}
                disabled={isSending}
                aria-invalid={isNoteTooLong ? 'true' : undefined}
                aria-describedby={`${id}-note-limit`}
                onChange={(event) => setNote(event.target.value)}
              />
              {/* A changing description would be read out on every keystroke. */}
              <p id={`${id}-note-limit`} hidden>{t('share.noteLimit', { max: SHARE_NOTE_MAX_LENGTH })}</p>
              <p className={`share-dialog__note-counter ${isNoteTooLong ? 'field__error' : 'field__hint'}`}>
                {isNoteCounterVisible ? t('share.noteLength', { count: noteLength, max: SHARE_NOTE_MAX_LENGTH }) : null}
              </p>
            </div>
            {errorKey ? <p className="field__error" role="alert">{t(errorKey, { id: recipientId })}</p> : null}
            <div className="ui-dialog__actions">
              <button type="button" className="ui-button--secondary" disabled={isSending} onClick={close}>{t('auth.cancel')}</button>
              <button type="submit" className="ui-primary-button" disabled={isSending}>
                {t(isSending ? 'share.sending' : 'share.button')}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
