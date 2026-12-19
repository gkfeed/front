import { describe, expect, it } from 'vitest';

import { getPriorityReaderItemIds } from './readerItemPriority';

describe('reader time-sensitive items', () => {
  it('boosts stories and live providers without boosting regular posts from the same source', () => {
    const links = [
      'https://example.com/story.mp4',
      'https://www.twitch.tv/channel',
      'https://www.hltv.org/matches/12345/team-a-vs-team-b',
      'https://onefootball.com/en/match/12345',
      'https://www.hltv.org/news/12345/article',
      'https://www.instagram.com/p/example/',
    ];
    const items = links.map((link, index) => ({
      id: index + 1, feedId: index === 4 ? 3 : index + 1, link, title: '', text: '',
    }));

    expect([...getPriorityReaderItemIds(items, [
      { id: 1, type: ' Stories ', title: '', url: '' },
      { id: 6, type: 'inst', title: '', url: '' },
    ], new Set())]).toEqual([1, 2, 3, 4]);
  });

  it('only boosts enabled live plugins while stories keep their independent priority', () => {
    const links = [
      'https://www.twitch.tv/channel',
      'https://www.hltv.org/matches/12345/team-a-vs-team-b',
      'https://onefootball.com/en/match/12345',
      'https://www.instagram.com/p/example/',
    ];
    const items = links.map((link, id) => ({ id: id + 1, feedId: id + 1, link, title: '', text: '' }));
    const feeds = [{ id: 4, type: 'stories', title: '', url: '' }];
    const ids = getPriorityReaderItemIds(items, feeds, new Set(['twitch', 'onefootball', 'instagram']));
    expect([...ids]).toEqual([2, 4]);
    expect([...getPriorityReaderItemIds(items, feeds, new Set())]).toEqual([1, 2, 3, 4]);
  });
});
