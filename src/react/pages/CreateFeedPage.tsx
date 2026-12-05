import { useCreateFeedPageModel } from '../adapters/feeds/useCreateFeedPageModel';
import { FeedCreator } from '../components/FeedCreator';

export function CreateFeedPage() {
  const preset = useCreateFeedPageModel();
  const url = useCreateFeedPageModel();
  return <FeedCreator drafts={{ preset, url }} />;
}
