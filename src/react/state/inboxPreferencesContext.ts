import { createContext, use } from 'react';

export type InboxPreferencesValue = {
  isInboxEnabled: boolean;
  setInboxEnabled: (enabled: boolean) => void;
};

export const InboxPreferencesContext = createContext<InboxPreferencesValue>({
  isInboxEnabled: true,
  setInboxEnabled: () => undefined,
});

export function useInboxPreferences() {
  return use(InboxPreferencesContext);
}
