import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { StateMessage } from './StateMessage';

type Permissions = { read: boolean; write: boolean; delete: boolean };
type Key = Permissions & { id: string; name: string; expiresAt: string | null; lastUsedAt: string | null };
const defaultAccess = { read: true, write: false, delete: false };
const endpoint = '/api/v2/mcp-keys';

type CopyTarget = 'copyPrompt' | 'copyKey';
type CopyFeedback = { target: CopyTarget; message?: 'copied' | 'copyError' };

function Access({ value, change, existing }: { existing?: boolean; value: Permissions; change: (next: Permissions) => void }) {
  const { t } = useTranslation();
  const [minimum, setMinimum] = useState(false);
  const id = useId();
  const { read, write, delete: remove } = value;
  return <div {...(!existing && { role: 'group', 'aria-labelledby': `${id}-title` })}>
    {!existing && <span className="field__label" id={`${id}-title`}>{t('mcp.permissions')}</span>}
    {(['read', 'write', 'delete'] as const).map((right) => (
      <label className="settings-row" key={right}>
        {existing || right === 'read' ? t(`mcp.${right}`) : <span>
          <span id={`${id}-${right}`}>{t(`mcp.${right}`)}</span>
          <small className="mcp__hint" id={`${id}-${right}-hint`}>{t(`mcp.${right}Hint`)}</small>
        </span>}
        <input type="checkbox" role="switch" checked={value[right]}
          {...(!existing && right !== 'read' && {
            'aria-labelledby': `${id}-${right}`, 'aria-describedby': `${id}-${right}-hint`,
          })}
          onChange={() => {
            const next = { read, write, delete: remove, [right]: !value[right] };
            if (existing && !Object.values(next).some(Boolean)) {
              setMinimum(true);
              return;
            }
            setMinimum(false);
            change(next);
          }} />
      </label>
    ))}
    {minimum && <small className="field__error" role="alert">{t('mcp.minimum')}</small>}
  </div>;
}

async function request(method: string, id = '', body?: object) {
  const response = await fetch(endpoint + (id ? '/' + encodeURIComponent(id) : ''), {
    method, cache: 'no-store', redirect: 'error',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error('MCP request failed');
  return response;
}

function RevokeDialog({ target, close, revoked }: {
  target: Key;
  close: () => void;
  revoked: () => void;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function revoke() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await request('DELETE', target.id);
    } catch {
      setBusy(false);
      setFailed(true);
      return;
    }
    dialog.current?.close();
    revoked();
  }

  return <dialog ref={dialog} className="settings-dialog settings-dialog--confirm" aria-labelledby="mcp-revoke-title"
    aria-describedby="mcp-revoke-warning" onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <form onSubmit={event => { event.preventDefault(); void revoke(); }}>
      <h2 id="mcp-revoke-title">{t('mcp.confirm', { name: target.name })}</h2>
      <p id="mcp-revoke-warning">{t('mcp.warning')}</p>
      {failed && <p className="field__error" role="alert">{t('mcp.revokeError')}</p>}
      <div className="ui-actions__confirm">
        <button type="button" className="ui-button--secondary" disabled={busy} onClick={close}>{t('mcp.cancel')}</button>
        <button type="submit" className="ui-button--danger" aria-disabled={busy}>{t('mcp.revoke')}</button>
      </div>
    </form>
  </dialog>;
}

export function McpSettings({ heading }: { heading: ReactNode }) {
  const { t, i18n } = useTranslation();
  const date = (value: Date) => value.toLocaleDateString(i18n.language, { dateStyle: 'medium' });
  function usage(value: string | null) {
    if (!value) return t('mcp.never');
    const used = new Date(value);
    return t('mcp.used', { date: date(used), time: used.toLocaleTimeString(i18n.language, { timeStyle: 'short' }) });
  }

  const prompt = t('mcp.prompt', { url: `${window.location.origin}/mcp` });
  const summary = useRef<HTMLElement>(null);
  const [target, setTarget] = useState<Key>();
  const [keys, setKeys] = useState<Key[]>([]);
  const [access, setAccess] = useState<Permissions>(defaultAccess);
  const [secret, setSecretValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<'load' | 'update'>();
  const [name, setName] = useState('');
  const [days, setDays] = useState(90);

  const [feedback, setFeedback] = useState<CopyFeedback | null>(null);

  function setSecret(value: string) {
    setFeedback(null);
    setSecretValue(value);
  }

  async function copy(target: CopyTarget) {
    const pending = { target };
    setFeedback(pending);
    try {
      await navigator.clipboard.writeText(target === 'copyPrompt' ? prompt : secret);
      setFeedback(current => current === pending ? { target, message: 'copied' } : current);
    } catch {
      setFeedback(current => current === pending ? { target, message: 'copyError' } : current);
    }
  }

  function copyButton(target: CopyTarget) {
    const message = feedback?.target === target ? feedback.message : undefined;
    return <>
      <button className="ui-button--secondary" type="button" onClick={() => void copy(target)}>
        {t(`mcp.${target}`)}
      </button>
      <small role="status" className={message === 'copyError' ? 'field__error' : undefined}>
        {message && t(`mcp.${message}`)}
      </small>
    </>;
  }

  async function refresh(action?: () => Promise<void>) {
    setBusy(true);
    setFailure(undefined);
    let step: 'update' | 'load' = 'update';
    try {
      await action?.();
      step = 'load';
      const response = await request('GET');
      setKeys(await response.json() as Key[]);
    } catch {
      setFailure(step);
    } finally {
      setBusy(false);
    }
  }

  return <details className="mcp" onToggle={({ currentTarget }) => {
    if (currentTarget.open) void refresh();
    else setSecret('');
  }}>
    <summary ref={summary}>{heading}</summary>
    <p className="mcp__prompt">{prompt}</p>
    <div className="mcp__actions">
      {copyButton('copyPrompt')}
    </div>
    {failure === 'load' && <StateMessage kind="error" compact headingLevel={3} title={t('mcp.loadError')} message={t('app.loadErrorHint')}>
      <button type="button" className="ui-button--secondary" onClick={() => void refresh()}>{t('live.tryAgain')}</button>
    </StateMessage>}
    {failure === 'update' && <p className="field__error" role="alert">{t('mcp.error')}</p>}
    {secret && <div className="mcp__card">
      <strong role="status">{t('mcp.once')}</strong>
      <code>{secret}</code>
      <div className="mcp__actions">
        {copyButton('copyKey')}
        <button className="ui-button--secondary" type="button" onClick={() => setSecret('')}>{t('mcp.close')}</button>
      </div>
    </div>}
    <form onSubmit={(event) => {
      event.preventDefault();
      void refresh(async () => {
        const response = await request('POST', '', { name, days, ...access });
        const result = await response.json() as { secret: string };
        setSecret(result.secret);
        setName('');
        setAccess(defaultAccess);
        setDays(90);
      });
    }}>
      <fieldset disabled={busy || Boolean(secret)} className="mcp__card" aria-label={t('mcp.new')}>
        <strong>{t('mcp.new')}</strong>
        <div className="mcp__row">
          <label className="field">
            <span className="field__label">{t('mcp.name')}</span>
            <input className="field__control" required maxLength={80} placeholder={t('mcp.nameExample')}
              value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="field">
            <span className="field__label">{t('mcp.expiry')}</span>
            <select className="field__control" value={days} onChange={(event) => setDays(Number(event.target.value))}>
              {[7, 30, 90, 0].map((n) => <option key={n} value={n}>{n ? t('mcp.days', { n, count: n }) : t('mcp.forever')}</option>)}
            </select>
          </label>
        </div>
        <Access value={access} change={setAccess} />
        <button className="ui-primary-button" type="submit" disabled={!name.trim() || !Object.values(access).some(Boolean)}>{t('mcp.create')}</button>
      </fieldset>
    </form>
    {keys.map((key) => (
      <fieldset className="mcp__card" key={key.id} disabled={busy} aria-label={key.name}>
        <strong>{key.name}</strong>
        <small className="mcp__meta">{key.expiresAt
          ? t('mcp.expires', { date: date(new Date(key.expiresAt)) })
          : t('mcp.forever')}</small>
        <small className="mcp__meta">{usage(key.lastUsedAt)}</small>
        <Access existing value={key} change={(next) => {
          void refresh(async () => { await request('PATCH', key.id, next); });
        }} />
        <button type="button" className="ui-button--secondary mcp__revoke"
          onClick={() => setTarget(key)}>{t('mcp.revoke')}</button>
      </fieldset>
    ))}
    {target && <RevokeDialog target={target} close={() => setTarget(undefined)} revoked={() => {
      setTarget(undefined);
      setSecret('');
      setKeys(current => current.filter(key => key.id !== target.id));
      summary.current?.focus();
      void refresh();
    }} />}
  </details>;
}
