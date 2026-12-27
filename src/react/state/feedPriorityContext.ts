import { createContext, use } from 'react';

export type FeedPriorityValue = {
  isAutomaticEnabled: boolean;
  setAutomaticEnabled: (isEnabled: boolean) => void;
};

export const FeedPriorityContext = createContext<FeedPriorityValue>({
  isAutomaticEnabled: true,
  setAutomaticEnabled: () => undefined,
});

export function useFeedPriority() {
  return use(FeedPriorityContext);
}
