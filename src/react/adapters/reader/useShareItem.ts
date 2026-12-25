import { useRef, useState } from 'react';

import {
  getShareNoteLength,
  parseRecipientId,
  SHARE_NOTE_MAX_LENGTH,
  toItemShareInput,
} from '../../domain/inbox';
import { getErrorStatus } from '../../domain/requestError';
import { useAuth } from '../../state/useAuth';
import { useFeatureUseCases } from '../../state/featureUseCasesContext';
import { randomId } from '../../telemetry/randomId';

type ShareStatus = 'idle' | 'sending' | 'success' | 'error';

export function useShareItem(itemId: number) {
  const { user } = useAuth();
  const { feeds } = useFeatureUseCases();
  const [recipient, setRecipient] = useState('');
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [status, setStatus] = useState<ShareStatus>('idle');
  const [errorKey, setErrorKey] = useState('');
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  const sending = useRef(false);

  const recipientId = parseRecipientId(recipient);
  const noteLength = getShareNoteLength(note);
  const recipientErrorKey = recipientId === null
    ? 'share.recipientInvalid'
    : recipientId === user?.id ? 'share.recipientSelf' : '';
  const isNoteTooLong = noteLength > SHARE_NOTE_MAX_LENGTH;

  function edit(update: () => void) {
    setStatus('idle');
    update();
  }

  async function send() {
    setSubmitted(true);
    if (recipientId === null || recipientErrorKey || isNoteTooLong || sending.current) return;

    const input = toItemShareInput(itemId, recipientId, note);
    const payload = JSON.stringify(input);
    // A lost response is safe to retry, while an edited share is a new one.
    if (attempt.current?.payload !== payload) attempt.current = { payload, key: randomId() };

    sending.current = true;
    setStatus('sending');
    try {
      await feeds.shareItem(input, attempt.current.key, user);
      setStatus('success');
    } catch (error) {
      setErrorKey(getShareErrorKey(error));
      setStatus('error');
    } finally {
      sending.current = false;
    }
  }

  return {
    recipient,
    recipientId,
    recipientErrorKey: submitted ? recipientErrorKey : '',
    note,
    noteLength,
    isNoteTooLong,
    status,
    errorKey: status === 'error' ? errorKey : '',
    setRecipient: (value: string) => edit(() => setRecipient(value)),
    setNote: (value: string) => edit(() => setNote(value)),
    send,
  };
}

function getShareErrorKey(error: unknown): string {
  const status = getErrorStatus(error);
  if (status === 401) return 'auth.sessionExpired';
  // The API does not say whether the item, the user or their Inbox is missing.
  return status === 404 ? 'share.notFound' : 'share.error';
}
