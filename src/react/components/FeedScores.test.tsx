// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { i18n } from '../i18n';
import { getFeedRecommendationScores, type FeedScoresResponse } from '../services/feedRecommendationScores';
import { FeedScores } from './FeedScores';

vi.mock('../services/feedRecommendationScores');
vi.mock('../telemetry/recommendationSubject', () => ({ getRecommendationSubjectId: () => 'reader' }));
vi.mock('../state/useAuth', () => ({ useAuth: () => ({ user: { id: 1, name: 'reader' } }) }));
const feeds = [
  { id: 1, title: 'Alpha', type: 'rss', url: 'https://example.com/a' },
  { id: 2, title: 'Beta', type: 'rss', url: 'https://example.com/b' },
];
const data: FeedScoresResponse = { classificationVersion: 2, viewedThresholdMs: 20000, feeds: [
  { subjectId: 'reader', feedId: 1, itemCount: 10, category: 'keep_for_later',
    counts: { keep_for_later: 6, delete_immediately: 3, delete_after_viewing: 1 },
    probabilities: { keep_for_later: .6, delete_immediately: .3, delete_after_viewing: .1 } },
  { subjectId: 'reader', feedId: 2, itemCount: 5, category: 'delete_after_viewing',
    counts: { keep_for_later: 0, delete_immediately: 1, delete_after_viewing: 4 },
    probabilities: { keep_for_later: 0, delete_immediately: .2, delete_after_viewing: .8 } },
] };
const renderScores = () => render(<MemoryRouter><FeedScores feeds={feeds} /></MemoryRouter>);
afterEach(async () => {
  cleanup();
  vi.resetAllMocks();
  await i18n.changeLanguage('en');
});

describe('feed score visualization', () => {
  it.each([
    ['ru', [1, 1, 6], ['12,5%', '12,5%', '75%']],
    ['en', [1, 1, 1], ['33.4%', '33.3%', '33.3%']],
    ['en', [4, 1, 1], ['66.7%', '16.7%', '16.6%']],
    ['en', [1, 2, 0], ['33%', '67%', '0%']],
    ['en', [0, 1, 7], ['0%', '12.5%', '87.5%']],
  ] as const)('matches summary, diagram and tooltips in %s for %j', async (locale, [keep, skip, viewed], expected) => {
    await i18n.changeLanguage(locale);
    const itemCount = keep + skip + viewed;
    vi.mocked(getFeedRecommendationScores).mockResolvedValue({ ...data, feeds: [{
      ...data.feeds[0], itemCount,
      counts: { keep_for_later: keep, delete_immediately: skip, delete_after_viewing: viewed },
      probabilities: { keep_for_later: keep / itemCount, delete_immediately: skip / itemCount, delete_after_viewing: viewed / itemCount },
    }] });
    const { container } = renderScores();
    const bar = await screen.findByRole('img');
    const labels = (selector: string) => [...container.querySelectorAll(selector)].map(el => el.textContent?.replace(/\s/g, ''));
    expect(labels('.feed-scores__summary strong')).toEqual(expected);
    expect(labels('.feed-scores__percentages > span')).toEqual(expected);
    expect(bar.title).toBe(bar.getAttribute('aria-label'));
    expect(bar.title.replace(/\s/g, '').match(/[\d.,]+%/g)).toEqual(expected);
    expected.forEach((value, index) => {
      expect(bar.children[index].getAttribute('title')?.replace(/\s/g, '')).toContain(value);
    });
  });

  it.each([
    [1, 'запись'],
    [2, 'записи'],
    [5, 'записей'],
    [11, 'записей'],
    [21, 'запись'],
  ] as const)('uses Russian score labels for %i entries', async (count, noun) => {
    await i18n.changeLanguage('ru');
    vi.mocked(getFeedRecommendationScores).mockResolvedValue({ ...data, feeds: [{
      ...data.feeds[0], itemCount: count,
      counts: { keep_for_later: count, delete_immediately: 0, delete_after_viewing: 0 },
      probabilities: { keep_for_later: 1, delete_immediately: 0, delete_after_viewing: 0 },
    }] });
    const { container } = renderScores();
    expect(await screen.findByText(`1 лента · ${count} ${noun}`)).toBeTruthy();
    expect(screen.getByText(`${count} ${noun}`, { selector: '.feed-scores__summary-count' })).toBeTruthy();
    expect(screen.getByText(`${count} ${noun}`, { selector: '.feed-scores__sample' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Alpha' }).getAttribute('href')).toBe('/feed/1');
    expect(container.querySelector('.feed-scores__source .sr-only')?.textContent).toBe(i18n.t('feedScores.categories.keep_for_later'));
    expect(container.querySelector('.feed-scores__summary .feed-scores__dot')).toBeNull();
    expect(container.querySelectorAll('.feed-scores__percentages .feed-scores__dot')).toHaveLength(3);
  });

  it('shows named distributions and sample counts, and filters and sorts without refetching', async () => {
    vi.mocked(getFeedRecommendationScores).mockResolvedValue(data);
    renderScores();
    expect(screen.getByRole('status').textContent).toContain('Loading');
    expect(await screen.findByRole('img', { name: 'Alpha: keep for later 60%, delete immediately 30%, after viewing 10%' })).toBeTruthy();
    expect(screen.getByText('2 feeds · 15 items')).toBeTruthy();
    const trigger = screen.getByRole('button', { name: 'Sort statistics' });
    expect(trigger.title).toBe('Sort statistics');
    fireEvent.click(trigger);
    const samples = screen.getByRole('menuitemradio', { name: 'By item count', checked: true });
    expect(document.activeElement).toBe(samples);
    fireEvent.keyDown(samples, { key: 'ArrowDown' });
    const viewed = screen.getByRole('menuitemradio', { name: 'By view percentage', checked: false });
    expect(document.activeElement).toBe(viewed);
    fireEvent.click(viewed);
    expect(document.activeElement).toBe(trigger);
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(trigger);
    expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'By view percentage', checked: true }));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('list').firstElementChild?.textContent).toContain('Beta');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search feeds' }), { target: { value: 'Alpha' } });
    expect(screen.queryByRole('link', { name: 'Beta' })).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('1 feed');
    const search = screen.getByRole<HTMLInputElement>('searchbox');
    fireEvent.change(search, { target: { value: 'missing' } });
    expect(screen.getByRole('status').textContent).toBe('No feeds foundTry another search.');
    expect(screen.queryByRole('list')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reset search' }));
    expect(search.value).toBe('');
    expect(document.activeElement).toBe(search);
    expect(screen.getByRole('status').textContent).toBe('2 feeds · 15 items');
    expect(screen.getByRole('list').firstElementChild?.textContent).toContain('Beta');
    expect(getFeedRecommendationScores).toHaveBeenCalledOnce();
  });

  it('combines matching item counts before rounding and matches the single remaining row', async () => {
    await i18n.changeLanguage('ru');
    vi.mocked(getFeedRecommendationScores).mockResolvedValue({
      ...data, feeds: [...data.feeds, { ...data.feeds[0], feedId: 3 }],
    });
    const { container } = renderScores();
    const search = await screen.findByRole('searchbox');
    const labels = (selector: string) => [...container.querySelectorAll(selector)].map(el => el.textContent?.replace(/\s/g, ''));
    fireEvent.change(search, { target: { value: ' a ' } });
    expect(screen.getByRole('status').textContent).toBe('2 ленты');
    expect(labels('.feed-scores__summary-count')).toEqual(['6записей', '4записи', '5записей']);
    expect(labels('.feed-scores__summary strong')).toEqual(['40%', '27%', '33%']);
    fireEvent.change(search, { target: { value: '1' } });
    expect(screen.getByRole('status').textContent).toBe('1 лента');
    expect(labels('.feed-scores__summary-count')).toEqual(['6записей', '3записи', '1запись']);
    expect(labels('.feed-scores__summary strong')).toEqual(labels('.feed-scores__percentages > span'));
  });

  it.each(['reset', 'clear', 'typing'])('restores statistics and help after no matches via %s', async method => {
    await i18n.changeLanguage('ru');
    vi.mocked(getFeedRecommendationScores).mockResolvedValue(data);
    const { container } = renderScores();
    const search = await screen.findByRole('searchbox');
    const summary = container.querySelector('.feed-scores__summary')!.textContent;
    const filter = (value: string) => fireEvent.change(search, { target: { value } });
    search.focus();
    filter('   ');
    expect(screen.getByRole('status').textContent).toBe('2 ленты · 15 записей');
    filter('нет');
    expect(document.activeElement).toBe(search);
    expect(screen.getByRole('status').textContent).toBe('Ленты не найденыПопробуйте изменить запрос.');
    expect(container.querySelector('.feed-scores__table')).toBeNull();
    expect(container.querySelector('.feed-scores__coverage')).toBeNull();
    expect(container.querySelector('.feed-scores__summary')).toBeNull();
    if (method === 'typing') filter('');
    else fireEvent.click(screen.getByRole('button', { name: method === 'reset' ? 'Сбросить поиск' : 'Очистить поиск' }));
    expect(document.activeElement).toBe(search);
    expect(container.querySelector('.feed-scores__summary')!.textContent).toBe(summary);
    expect(screen.getByRole('status').textContent).toBe('2 ленты · 15 записей');
    expect(screen.getByRole('button', { name: 'Как учитываются просмотры' })).toBeTruthy();
  });

  it('localizes the toolbar and dismisses the menu on outside press', async () => {
    await i18n.changeLanguage('ru');
    vi.mocked(getFeedRecommendationScores).mockResolvedValue(data);
    renderScores();
    const search = await screen.findByPlaceholderText('Поиск лент');
    fireEvent.click(screen.getByRole('button', { name: 'Сортировка статистики' }));
    expect(screen.getByRole('menuitemradio', { name: 'По количеству записей', checked: true })).toBeTruthy();
    expect(screen.getByRole('menuitemradio', { name: 'По доле просмотров' })).toBeTruthy();
    fireEvent.pointerDown(search);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('orders the toolbar, summary, feed list and coverage with view help', async () => {
    await i18n.changeLanguage('ru');
    vi.mocked(getFeedRecommendationScores).mockResolvedValue(data);
    renderScores();
    const refresh = () => screen.getByRole('button', { name: 'Обновить' });
    expect(refresh().getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('status').textContent).toBe('Загружаем статистику…');
    expect(screen.queryByText(i18n.t('feedScores.description'))).toBeNull();
    fireEvent.click(refresh());
    const coverage = await screen.findByText('2 ленты · 15 записей');
    const toolbar = refresh().parentElement!;
    expect(toolbar.contains(screen.getByRole('searchbox'))).toBe(true);
    expect(toolbar.contains(screen.getByRole('button', { name: 'Сортировка статистики' }))).toBe(true);
    const summary = toolbar.nextElementSibling!;
    expect(summary.classList.contains('feed-scores__summary')).toBe(true);
    const list = screen.getByRole('list');
    expect(summary.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(list.compareDocumentPosition(coverage) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const info = screen.getByRole('button', { name: 'Как учитываются просмотры' });
    expect(info.parentElement).toBe(coverage.parentElement);
    const note = screen.getByText(i18n.t('feedScores.note'));
    expect(info.getAttribute('popovertarget')).toBe(note.id);
    expect(note.getAttribute('popover')).toBe('auto');
    expect(screen.queryByText(i18n.t('feedScores.description'))).toBeNull();
    const button = refresh();
    button.focus();
    fireEvent.click(button);
    expect(screen.getByRole('status').textContent).toBe('Загружаем статистику…');
    expect(document.activeElement).toBe(button);
    await screen.findByText('2 ленты · 15 записей');
    expect(document.activeElement).toBe(button);
    expect(getFeedRecommendationScores).toHaveBeenCalledTimes(2);
  });

  it('shows an actionable empty state without made-up scores', async () => {
    vi.mocked(getFeedRecommendationScores).mockResolvedValue({ ...data, feeds: [] });
    renderScores();
    expect(await screen.findByRole('heading', { name: 'Not enough data yet', level: 2 })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Keep or delete cards to see your stats')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open reader' }).getAttribute('href')).toBe('/reader?view=review');
    expect(screen.getByRole('button', { name: 'Refresh' }).getAttribute('aria-disabled')).toBe('false');
    expect(screen.getByText(i18n.t('feedScores.description'))).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('replaces the refresh row with a retry after a failed score request', async () => {
    vi.mocked(getFeedRecommendationScores).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(data);
    renderScores();
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByRole('heading', { name: 'Could not load statistics' })).toBeTruthy();
    expect(alert.textContent).toContain('Check your connection and try again.');
    expect(screen.queryByRole('button', { name: 'Refresh' })).toBeNull();
    expect(screen.queryByText(i18n.t('feedScores.description'))).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByRole('link', { name: 'Alpha' })).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy();
    expect(getFeedRecommendationScores).toHaveBeenCalledTimes(2);
  });
});
