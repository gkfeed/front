import { useTranslation } from 'react-i18next';
import { getLiveballSnapshot } from '../../../shared/providerData/liveball';
import { LiveballMatch } from './previews/LiveballMatch';
import { parseLiveballMatch } from '../domain/liveballMatch';

import type { FeedItemCardModel } from './useFeedItemCardModel';
import { localizeFeedItemPreview } from './previewLocalization';
import { FeedItemCardProviderContent } from './providers/FeedItemCardProviderContent';
import { StandardCopy } from './providers/providerRenderers/common';
import { TelegramPost } from './TelegramPost';
import { isTelegramPost } from '../domain/feedItemUrls';
import { PluginRenderBoundary } from './PluginRenderBoundary';

export function FeedItemCardContent({
  facts,
  sourceTitle,
  sourceType,
  onOpenArticle,
}: {
  facts: FeedItemCardModel;
  sourceTitle?: string;
  sourceType?: string;
  onOpenArticle?: () => void;
}) {
  const { t } = useTranslation();
  if (isTelegramPost(facts.item.link)) return <TelegramPost item={facts.item} sourceTitle={sourceTitle} />;
  const liveballMatch = facts.provider === 'liveball' ? parseLiveballMatch(facts.item) : null;
  if (liveballMatch) return <LiveballMatch item={facts.item} match={liveballMatch} snapshot={getLiveballSnapshot(facts.openGraphPreview?.providerData)} />;
  const localizedPreview = facts.visiblePreview
    ? localizeFeedItemPreview(facts.visiblePreview, t)
    : null;

  const displayHostname = facts.hostname ?? t('feed.item');
  const genericFacts: FeedItemCardModel = {
    ...facts,
    provider: 'generic',
    simpleImage: false,
    visiblePreview: null,
    description: null,
    canReadArticle: false,
  };
  const sharedProps = { facts: genericFacts, localizedPreview: null, displayHostname, sourceType };

  return (
    <PluginRenderBoundary
      key={`${facts.provider}:${facts.item.id}`}
      pluginId={facts.provider}
      fallback={(
        <>
          <StandardCopy {...sharedProps} />
        </>
      )}
    >
      <FeedItemCardProviderContent
        facts={facts}
        localizedPreview={localizedPreview}
        displayHostname={displayHostname}
        sourceType={sourceType}
        previewPlaceholder={(
          <div
            className="reader-card__preview-placeholder"
            role="status"
            aria-label={t('preview.loading')}
          />
        )}
        onOpenArticle={onOpenArticle}
      />
    </PluginRenderBoundary>
  );
}
