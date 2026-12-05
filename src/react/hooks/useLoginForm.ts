import { useCallback, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { getErrorStatus } from '../domain/requestError';
import type { Credentials } from '../types';

export type LoginFormState = Credentials;
export type LoginFieldName = keyof LoginFormState;

interface UseLoginFormOptions {
  authenticate: (credentials: Credentials) => Promise<void>;
  authenticateWithPasskey: () => Promise<void>;
  onAuthenticated: () => void;
}

const EMPTY_FORM: LoginFormState = { username: '', password: '' };

export function useLoginForm({ authenticate, authenticateWithPasskey, onAuthenticated }: UseLoginFormOptions) {
  const { t } = useTranslation();
  const pending = useRef(false);
  const [form, setForm] = useState<LoginFormState>(EMPTY_FORM);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const isValid = Boolean(form.username.trim() && form.password);

  const submit = useCallback(async (action: () => Promise<void>, passkey: boolean) => {
    if (pending.current) return;
    pending.current = true;
    setIsSubmitting(true);
    setErrorMessage('');
    // The password lives only in the form and the in-flight request.
    setForm((current) => ({ ...current, password: '' }));
    setSubmitted(false);
    try {
      await action();
      setForm(EMPTY_FORM);
      onAuthenticated();
    } catch (error) {
      const status = getErrorStatus(error);
      if (status === 403) setErrorMessage(t('auth.originRejected'));
      else if (status === 503) setErrorMessage(t(passkey ? 'auth.passkeyUnavailable' : 'auth.serviceUnavailable'));
      else if (status === 401 && !passkey) setErrorMessage(t('auth.invalidCredentials'));
      else setErrorMessage(t(passkey ? 'auth.passkeyError' : 'auth.signInError'));
    } finally {
      pending.current = false;
      setIsSubmitting(false);
    }
  }, [onAuthenticated, t]);

  const onSubmit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isValid) {
      setSubmitted(true);
      return;
    }
    void submit(() => authenticate({ ...form, username: form.username.trim() }), false);
  }, [authenticate, form, isValid, submit]);

  const onChange = useCallback((name: LoginFieldName, value: string) => {
    setErrorMessage('');
    setForm((current) => ({ ...current, [name]: value }));
  }, []);

  return {
    form, submitted, isValid, isSubmitting, errorMessage, onSubmit, onChange,
    onPasskey: () => void submit(authenticateWithPasskey, true),
  };
}
