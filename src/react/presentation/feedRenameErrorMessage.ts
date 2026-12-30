import { getErrorStatus } from '../domain/requestError';

type Translator = (key: string, options?: Record<string, unknown>) => string;

export function getFeedRenameErrorMessage(error: unknown, name: string, t: Translator): string {
  switch (getErrorStatus(error)) {
    case 401:
    case 403: return t('auth.sessionExpired');
    case 404: return t('feedRename.notFound');
    case 405: return t('feedRename.unsupported');
    case 409: return t('feedRename.conflict', { name });
    default: return t('feedRename.error');
  }
}
