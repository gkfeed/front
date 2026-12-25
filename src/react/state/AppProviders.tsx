import type { ReactNode } from 'react';

import type { FeatureUseCases } from '../application/featureComposition';
import { AuthProvider } from './AuthProvider';
import { FeedPriorityProvider } from './FeedPriorityProvider';
import { FeatureUseCasesProvider } from './FeatureUseCasesProvider';
import { InboxPreferencesProvider } from './InboxPreferencesProvider';
import { NsfwPreferencesProvider } from './NsfwPreferencesProvider';
import { ReaderItemOrderPreferencesProvider } from './ReaderItemOrderPreferencesProvider';
import { PluginSettingsProvider } from './PluginSettingsProvider';
import { PluginPreferencesProvider } from './PluginPreferencesProvider';

export function AppProviders({
  children,
  useCases,
}: {
  children: ReactNode;
  useCases?: FeatureUseCases;
}) {
  return (
    <FeatureUseCasesProvider useCases={useCases}>
      <AuthProvider>
        <FeedPriorityProvider>
          <NsfwPreferencesProvider>
            <PluginPreferencesProvider>
              <PluginSettingsProvider>
                <ReaderItemOrderPreferencesProvider>
                  <InboxPreferencesProvider>{children}</InboxPreferencesProvider>
                </ReaderItemOrderPreferencesProvider>
              </PluginSettingsProvider>
            </PluginPreferencesProvider>
          </NsfwPreferencesProvider>
        </FeedPriorityProvider>
      </AuthProvider>
    </FeatureUseCasesProvider>
  );
}
