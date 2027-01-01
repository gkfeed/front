import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { usePasskeys } from '../hooks/usePasskeys';
import { StateMessage } from './StateMessage';

type Action = { id: string; name: string } | 'add';

export function PasskeySettings({ heading }: { heading: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { keys, save, reload, supported } = usePasskeys();
  const [action, setAction] = useState<Action>();
  const card = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (window.location.hash !== '#security') return;
    card.current!.open = true;
    card.current!.scrollIntoView({ block: 'center' });
  }, []);
  const date = (value: string) => new Date(value).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });
  return <details id="security" ref={card} className="passkeys">
    <summary>{heading}</summary>
    <div className="passkeys__row">
      <strong>{t('passkeys.title')}</strong>
      <button className="ui-primary-button" disabled={!supported || !keys} onClick={() => setAction('add')}>
        {t('passkeys.add')}
      </button>
    </div>
    {!supported && <p>{t('passkeys.unsupported')}</p>}
    {keys === undefined && <p role="status">{t('app.loading')}</p>}
    {keys === null && <StateMessage kind="error" compact headingLevel={3} title={t('passkeys.loadError')} message={t('app.loadErrorHint')}>
      <button type="button" className="ui-button--secondary" onClick={reload}>{t('live.tryAgain')}</button>
    </StateMessage>}
    {keys?.length === 0 && <p>{t('passkeys.empty')}</p>}
    {keys?.map((key) => {
      const created = date(key.created);
      const name = key.name || created;
      const used = key.used ? new Date(key.used) : null;
      return <div className="passkeys__row" key={key.id}>
        <div>
          <strong>{key.name || t('passkeys.unnamed')}</strong>
          <small>{t('passkeys.created', { date: created })}</small>
          <small>{used ? t('passkeys.used', {
            date: used.toLocaleDateString(i18n.language, { dateStyle: 'medium' }),
            time: used.toLocaleTimeString(i18n.language, { timeStyle: 'short' }),
          }) : t('passkeys.never')}</small>
        </div>
        <button className="ui-button--secondary passkeys__remove" onClick={() => setAction({ id: key.id, name })}>{t('passkeys.remove')}</button>
      </div>;
    })}
    {action && <PasskeyDialog action={action} last={keys?.length === 1} save={save} close={() => setAction(undefined)} />}
  </details>;
}

function PasskeyDialog({ action, last, save, close }: {
  action: Action;
  last: boolean;
  save: ReturnType<typeof usePasskeys>['save'];
  close: () => void;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await save(name, action === 'add' ? undefined : action.id);
      close();
    } catch (error) {
      if (!(action === 'add' && error instanceof DOMException && error.name === 'NotAllowedError')) setFailed(true);
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className={`ui-dialog settings-dialog settings-dialog--${action === 'add' ? 'add' : 'confirm'}`}
    aria-labelledby="passkey-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) close(); }}>
    <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <h2 id="passkey-title" className="ui-dialog__title">{action === 'add' ? t('passkeys.add') : t('passkeys.confirm', { name: action.name })}</h2>
      {action === 'add' ? <label className="field">
        <span className="field__label">{t('passkeys.name')}</span>
        <input className="field__control" value={name} onChange={(event) => setName(event.target.value)} disabled={busy} />
      </label> : last && <p>{t('passkeys.last')}</p>}
      {failed && <p className="field__error" role="alert">{t('passkeys.error')}</p>}
      <div className="ui-dialog__actions">
        <button type="button" className="ui-button--secondary" disabled={busy} onClick={close}>{t('passkeys.cancel')}</button>
        <button type="submit" className={action === 'add' ? 'ui-primary-button' : 'ui-button--danger'} disabled={busy}>
          {action === 'add' ? t('passkeys.next') : t('passkeys.remove')}
        </button>
      </div>
    </form>
  </dialog>;
}
