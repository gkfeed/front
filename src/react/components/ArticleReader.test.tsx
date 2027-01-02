// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ReactNode } from 'react';
import type { ArticlePreview } from '../../../shared/articleContracts';
import { createFeatureComposition, type FeatureUseCases } from '../application/featureComposition';
import { FeatureUseCasesContext } from '../state/featureUseCasesContext';
import { ArticleReaderDialog } from './ArticleReaderDialog';
import { ArticleReaderLink, ArticleReaderOverlay } from './ArticleReader';
import { useArticleReader } from '../hooks/useArticleReader';
import { createStatusError } from '../testUtils';

afterEach(cleanup);

function renderWithPreview(ui: ReactNode, preview: Partial<FeatureUseCases['preview']>, container?: HTMLElement) {
  const composition = createFeatureComposition();
  return render(<FeatureUseCasesContext.Provider value={{
    ...composition, preview: { ...composition.preview, ...preview },
  }}>{ui}</FeatureUseCasesContext.Provider>, { container });
}

const articleUrl = 'https://trashbox.ru/link/cloudflare-os';

function mockArticle(preview: Partial<ArticlePreview> = {}) {
  return vi.fn().mockResolvedValue({
    url: articleUrl,
    title: 'Cloudflare OS',
    byline: null,
    excerpt: null,
    blocks: [],
    ...preview,
  });
}

describe('ArticleReaderLink', () => {
  it('marks the original link as external without changing its name', () => {
    render(<ArticleReaderLink url={articleUrl} enabled={false} onOpen={vi.fn()} />);

    const link = screen.getByRole('link', { name: 'Open original' });
    expect(link.textContent).toBe('Open original\u00a0');
    expect(link.querySelector('[aria-hidden="true"] > svg')?.getAttribute('width')).toBe('14');
    expect(link.getAttribute('href')).toBe(articleUrl);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noreferrer');
  });

  it('keeps article content hidden and unloaded until the existing link is activated', async () => {
    const getArticle = mockArticle({ byline: 'Svidetel', blocks: [{ type: 'paragraph', text: 'Полный текст статьи.' }] });
    renderWithPreview(<ArticleReaderHarness />, { loadArticle: getArticle });

    expect(screen.queryByText('Полный текст статьи.')).toBeNull();
    expect(getArticle).not.toHaveBeenCalled();

    const link = screen.getByRole('link', { name: 'Read article' });
    expect(link.textContent).toBe('Read article');
    expect(link.getAttribute('href')).toBe(articleUrl);
    expect(link.hasAttribute('target')).toBe(false);
    fireEvent.click(link);

    expect(await screen.findByRole('heading', { name: 'Cloudflare OS' })).toBeTruthy();
    expect(screen.getByText('Полный текст статьи.')).toBeTruthy();
    expect(getArticle).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('renders code as text with its line breaks and continues split lists', async () => {
    const code = 'if (a < b) {\n\treturn "<b>x</b>";\n}';
    renderWithPreview(<ArticleReaderHarness />, { loadArticle: mockArticle({ blocks: [
      { type: 'code', text: code },
      { type: 'list', ordered: true, items: ['Third'], start: 3 },
    ] }) });
    fireEvent.click(screen.getByRole('link', { name: 'Read article' }));

    const list = await screen.findByRole('list');
    expect(list.getAttribute('start')).toBe('3');
    const pre = screen.getByRole('dialog').querySelector('pre')!;
    expect(pre.querySelector(':scope > code')?.textContent).toBe(code);
    expect(pre.querySelector('b')).toBeNull();
    expect(pre.tabIndex).toBe(0);
  });

  it('announces loading and hides the placeholder from screen readers', async () => {
    let finish!: (article: ArticlePreview) => void;
    renderWithPreview(<ArticleReaderHarness />, {
      loadArticle: () => new Promise((resolve) => { finish = resolve; }),
    });
    fireEvent.click(screen.getByRole('link', { name: 'Read article' }));

    expect((await screen.findByRole('status')).textContent).toBe('Parsing article…');
    expect(screen.queryByRole('heading')).toBeNull();
    expect(document.querySelector('.ui-skeleton')).toBeTruthy();

    finish({ url: articleUrl, title: 'Cloudflare OS', byline: null, excerpt: null, blocks: [] });
    expect(await screen.findByRole('heading', { name: 'Cloudflare OS' })).toBeTruthy();
    expect(document.querySelector('.ui-skeleton')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('traps focus inside the modal and restores it to the activating link', async () => {
    renderWithPreview(<ArticleReaderHarness />, { loadArticle: mockArticle() });

    const activatingLink = screen.getByRole('link', { name: 'Read article' });
    activatingLink.focus();
    fireEvent.click(activatingLink);

    const dialog = await screen.findByRole('dialog');
    const close = dialog.querySelector<HTMLButtonElement>('.article-reader__close')!;
    const original = within(dialog).getByRole('link', { name: /^Original/i });
    expect(document.activeElement).toBe(close);
    for (const [control, label] of [[close, 'Back'], [original, 'Original']] as const) {
      expect(control.textContent).toBe(label);
      expect(control.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    }

    original.focus();
    fireEvent.keyDown(original, { key: 'Tab' });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(original);

    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(activatingLink);
  });

  it('renders the article inside the native fullscreen element', async () => {
    const main = document.createElement('main');
    document.body.append(main);
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: main,
    });

    try {
      renderWithPreview(<ArticleReaderHarness />, { loadArticle: mockArticle() }, main);

      fireEvent.click(screen.getByRole('link', { name: 'Read article' }));

      const dialog = await screen.findByRole('dialog');
      expect(dialog.parentElement).toBe(main);
      expect(await screen.findByRole('heading', { name: 'Cloudflare OS' })).toBeTruthy();
    } finally {
      Reflect.deleteProperty(document, 'fullscreenElement');
      main.remove();
    }
  });
});

function ArticleReaderHarness() {
  const reader = useArticleReader(articleUrl);
  return (
    <>
      <ArticleReaderLink url={articleUrl} enabled onOpen={reader.open} />
      <ArticleReaderOverlay reader={reader} originalUrl={articleUrl} />
    </>
  );
}

describe('article summary', () => {
  const article = { url: 'https://example.com/story', title: 'Story', byline: null, excerpt: null,
    blocks: [{ type: 'paragraph' as const, text: 'Article text.' }] };
  function mount(loadArticleSummary: (url: string, signal?: AbortSignal) => Promise<{ summary: string }>) {
    return renderWithPreview(
      <ArticleReaderDialog article={article} status="success" originalUrl={article.url} onClose={vi.fn()} onRetry={vi.fn()} />,
      { loadArticleSummary },
    );
  }

  it('loads only on click, shows Russian text and prevents duplicate requests', async () => {
    const load = vi.fn().mockResolvedValue({ summary: 'Первое предложение. Второе предложение.' });
    mount(load);
    expect(load).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Summary' }));
    expect(await screen.findByText('Первое предложение. Второе предложение.')).toBeTruthy();
    expect(screen.getByText('Первое предложение. Второе предложение.').lang).toBe('ru');
    expect(load).toHaveBeenCalledWith(article.url, expect.any(AbortSignal));
    expect((screen.getByRole('button', { name: 'Summary' }) as HTMLButtonElement).disabled).toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('offers retry after an error', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ summary: 'Первое предложение. Второе предложение.' });
    mount(load);
    fireEvent.click(screen.getByRole('button', { name: 'Summary' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Первое предложение. Второе предложение.')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('explains that a missing server key disables summaries', async () => {
    mount(vi.fn().mockRejectedValue(createStatusError('unavailable', 503)));
    fireEvent.click(screen.getByRole('button', { name: 'Summary' }));
    expect((await screen.findByRole('alert')).textContent)
      .toBe('Summaries are unavailableAn OpenRouter key is required on the server.');
  });

  it('aborts a pending summary when the dialog unmounts', async () => {
    const load = vi.fn().mockImplementation(() => new Promise(() => {}));
    const view = mount(load);
    fireEvent.click(screen.getByRole('button', { name: 'Summary' }));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    const signal = load.mock.calls[0]![1] as AbortSignal;
    view.unmount();
    expect(signal.aborted).toBe(true);
  });
});
