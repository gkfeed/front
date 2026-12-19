import {
  createPreviewUseCases,
  type PreviewConcurrencyLimiter,
} from './application/previewUseCases.js';
import type { PreviewUseCases } from './application/previewContracts.js';
import { withPreviewLimit } from './preview/previewLimiter.js';
import { previewProviderPorts } from './transport/previewAdapters.js';

export interface PreviewCompositionOptions {
  ports?: PreviewUseCases;
  limit?: PreviewConcurrencyLimiter;
}

export function createPreviewComposition({
  ports = previewProviderPorts,
  limit = withPreviewLimit,
}: PreviewCompositionOptions = {}): PreviewUseCases {
  return createPreviewUseCases(ports, limit);
}

/**
 * The only place where application use cases are wired to infrastructure.
 * HTTP transport receives the resulting application contract through apiRouter.
 */
export const previewUseCases: PreviewUseCases = createPreviewComposition();
