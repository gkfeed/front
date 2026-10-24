import { FEED_TYPE_OPTIONS } from '../../../shared/feedTypes';

export { FEED_TYPE_OPTIONS };
export {
  isFeedType,
  type FeedType,
  type FeedTypeOption,
} from '../../../shared/feedTypes';

// These frontend types are not in the production API's feed_types catalog.
const UNSUPPORTED_CREATION_TYPES = new Set(['author.today', 'liveball', 'telegram']);
export const FEED_CREATION_TYPE_OPTIONS = FEED_TYPE_OPTIONS.filter(({ value }) => (
  !UNSUPPORTED_CREATION_TYPES.has(value)
));
export const INSTAGRAM_BOTH = 'inst+stories';
