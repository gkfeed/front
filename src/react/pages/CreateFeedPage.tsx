import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useCreateFeedPageModel } from '../adapters/feeds/useCreateFeedPageModel';
import { useFeedsList } from '../adapters/feeds/useFeedsList';
import { FeedCreator } from '../components/FeedCreator';
import {
  getFeedSubscriptionPresetType,
  type FeedSubscriptionPresetType,
} from '../domain/feedSubscriptionPresets';

export function CreateFeedPage() {
  const { t } = useTranslation();
  const { feeds, isLoading, errorMessage, retry } = useFeedsList(t);
  const [confirmedPresets, setConfirmedPresets] = useState<ReadonlySet<FeedSubscriptionPresetType>>(new Set());
  const added = new Set(confirmedPresets);
  for (const feed of feeds) {
    const type = getFeedSubscriptionPresetType(feed);
    if (type) added.add(type);
  }

  function markPresetAdded(type: FeedSubscriptionPresetType) {
    setConfirmedPresets((current) => new Set(current).add(type));
  }

  const preset = useCreateFeedPageModel(added, markPresetAdded);
  const url = useCreateFeedPageModel(added, markPresetAdded);
  return <FeedCreator drafts={{ preset, url }} presets={{ added, isLoading, errorMessage, retry }} />;
}
