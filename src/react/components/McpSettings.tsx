import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

type Permissions = { read: boolean; write: boolean; delete: boolean };
type Key = Permissions & { id: string; name: string; expiresAt: string | null; lastUsedAt: string | null };
const defaultAccess = { read: true, write: false, delete: false };
const endpoint = '/api/v2/mcp-keys';

function Access({ value, change }: { value: Permissions; change: (next: Permissions) => void }) {
  const { t } = useTranslation();
  const { read, write, delete: remove } = value;
  return <div className="mcp__row">
    {(['read', 'write', 'delete'] as const).map((right) => (
      <label key={right}>
        <input type="checkbox" role="switch" checked={value[right]}
          onChange={() => change({ read, write, delete: remove, [right]: !value[right] })} />
        {t(`mcp.${right}`)}
      </label>
    ))}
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

export function McpSettings({ heading }: { heading: ReactNode }) {
  const { t, i18n } = useTranslation();
  const [keys, setKeys] = useState<Key[]>([]);
  const [access, setAccess] = useState<Permissions>(defaultAccess);
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState('');
  const [days, setDays] = useState(90);

  async function refresh(action?: () => Promise<void>) {
    setBusy(true);
    setFailed(false);
    try {
      await action?.();
      const response = await request('GET');
      setKeys(await response.json() as Key[]);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return <details className="mcp" onToggle={({ currentTarget }) => {
    if (currentTarget.open) void refresh();
    else setSecret('');
  }}>
    <summary>{heading}</summary>
    <h3>{t('mcp.manage')}</h3>
    <p>{t('mcp.connect')}</p>
    <code>{window.location.origin}/mcp</code>
    <p>{t('mcp.hint')}</p>
    {failed && <div role="alert">{t('mcp.error')} <button type="button" onClick={() => void refresh()}>{t('mcp.retry')}</button></div>}
    {secret && <div className="mcp__card" role="status">
      <strong>{t('mcp.once')}</strong>
      <code>{secret}</code>
      <button type="button" onClick={() => setSecret('')}>{t('mcp.close')}</button>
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
      <fieldset disabled={busy || Boolean(secret)} className="mcp__card">
        <legend>{t('mcp.new')}</legend>
        <div className="mcp__row">
          <input required maxLength={80} aria-label={t('mcp.name')} placeholder={t('mcp.name')}
            value={name} onChange={(event) => setName(event.target.value)} />
          <select aria-label={t('mcp.expiry')} value={days} onChange={(event) => setDays(Number(event.target.value))}>
            {[7, 30, 90, 0].map((n) => <option key={n} value={n}>{n ? t('mcp.days', { n, count: n }) : t('mcp.forever')}</option>)}
          </select>
        </div>
        <Access value={access} change={setAccess} />
        <button type="submit" disabled={!name.trim() || !Object.values(access).some(Boolean)}>{t('mcp.create')}</button>
      </fieldset>
    </form>
    {keys.map((key) => (
      <fieldset className="mcp__card" key={key.id} disabled={busy}>
        <legend>{key.name}</legend>
        <small>{t('mcp.expiry')} · {key.expiresAt ? new Date(key.expiresAt).toLocaleDateString(i18n.language) : t('mcp.forever')}</small>
        <small>{t('mcp.used')} · {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleString(i18n.language) : t('mcp.never')}</small>
        <Access value={key} change={(next) => {
          if (!Object.values(next).some(Boolean)) return window.alert(t('mcp.minimum'));
          void refresh(async () => { await request('PATCH', key.id, next); });
        }} />
        <button type="button" className="mcp__revoke" onClick={() => {
          if (window.confirm(t('mcp.confirm', { name: key.name }))) {
            void refresh(async () => { await request('DELETE', key.id); setSecret(''); });
          }
        }}>{t('mcp.revoke')}</button>
      </fieldset>
    ))}
  </details>;
}
