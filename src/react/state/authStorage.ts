export const AUTH_STORAGE_KEY = 'gkfeed.credentials';

export function removeStoredCredentials(): void {
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Storage can be disabled. Session restoration still uses the browser cookie.
  }
}
