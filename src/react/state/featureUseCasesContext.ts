import { createContext, useContext, useMemo } from 'react';

import { createFeatureComposition, type FeatureUseCases } from '../application/featureComposition';

export const FeatureUseCasesContext = createContext<FeatureUseCases | null>(null);

export function useFeatureUseCases(): FeatureUseCases {
  const value = useContext(FeatureUseCasesContext);
  return useMemo(() => value ?? createFeatureComposition(), [value]);
}
