import { isArticlePreview, isArticleSummary } from '../../../shared/articleContracts';
import { createBffUrlLoader } from './bffClient';

export const getArticle = createBffUrlLoader({
  endpoint: '/bff/article',
  resourceName: 'article',
  validate: isArticlePreview,
  httpErrorName: 'Article',
  timeoutMs: 20_000,
});

export const getArticleSummary = createBffUrlLoader({
  endpoint: '/bff/article-summary',
  resourceName: 'article summary',
  validate: isArticleSummary,
  timeoutMs: 35_000,
});
