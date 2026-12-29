import { useEffect, useRef, useState } from 'react';
import { canRegisterPasskey, deletePasskey, listPasskeys, registerPasskey } from '../services/passkeys';

type Keys = Awaited<ReturnType<typeof listPasskeys>>;

export function usePasskeys(reminderOnly = false) {
  const [keys, setKeys] = useState<Keys | null>();
  const [revision, setRevision] = useState(0);
  const operation = useRef<AbortController | null>(null);

  useEffect(() => {
    if (reminderOnly && !canRegisterPasskey()) return;
    const controller = new AbortController();
    operation.current = controller;
    const { signal } = controller;
    void listPasskeys(signal).then(
      (result) => { if (!signal.aborted) setKeys(result); },
      () => { if (!signal.aborted) setKeys(null); },
    );
    return () => controller.abort();
  }, [revision, reminderOnly]);

  function reload() {
    setKeys(undefined);
    setRevision((value) => value + 1);
  }

  async function save(name: string, removeId?: string) {
    const { signal } = operation.current!;
    if (removeId === undefined) await registerPasskey(name.trim(), signal);
    else await deletePasskey(removeId, signal);
    signal.throwIfAborted();
    reload();
  }

  return { keys, reload, save, supported: canRegisterPasskey() };
}
