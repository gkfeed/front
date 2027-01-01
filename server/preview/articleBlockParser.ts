import { parseHTML } from 'linkedom';

import type { ArticleBlock } from '../../shared/articleContracts.js';
import { resolveHttpUrl } from './html.js';

// Every table row is a block, so a long table must not push out the rest of the article.
const MAX_BLOCKS = 2_000;
const MAX_TEXT_LENGTH = 120_000;

// Nothing here is rendered as article copy, although all of it is part of `textContent`.
const EXCLUDED = [
  'script', 'style', 'template', 'noscript', '[hidden]',
  'nav', 'iframe', 'svg', 'canvas', 'audio', 'video', 'object',
  'label', 'input', 'select', 'textarea',
].join(',');

const INLINE_TAGS = new Set([
  'a', 'abbr', 'acronym', 'b', 'bdi', 'bdo', 'big', 'cite', 'code', 'data', 'del', 'dfn', 'em', 'font',
  'i', 'ins', 'kbd', 'mark', 'nobr', 'picture', 'q', 'rb', 'rp', 'rt', 'ruby', 's', 'samp', 'small',
  'source', 'span', 'strike', 'strong', 'sub', 'sup', 'time', 'tt', 'u', 'var', 'wbr',
]);

// A table row with any of these lays out content instead of holding data.
const LAYOUT_CONTENT = 'h1,h2,h3,h4,h5,h6,ul,ol,dl,pre,blockquote,table,figure,p ~ p,div ~ div';

interface TextMode {
  emit: (text: string) => void;
  /** Nested blocks stay in the same text, separated by a space. */
  joinBlocks?: boolean;
  /** Images follow the text instead of splitting it. */
  deferImages?: boolean;
}

export function extractBlocks(content: string, baseUrl: URL): ArticleBlock[] {
  const { document } = parseHTML(`<html><body>${content}</body></html>`);
  removeInvisibleContent(document);

  const blocks: ArticleBlock[] = [];
  let textLength = 0;
  let list: { items: string[]; ordered: boolean; start: number } | null = null;

  const push = (block: ArticleBlock, length: number) => {
    if (blocks.length >= MAX_BLOCKS || textLength + length > MAX_TEXT_LENGTH) return;
    blocks.push(block);
    textLength += length;
  };

  const pushListItems = () => {
    if (!list?.items.length) return;
    const { items, ordered, start } = list;
    push({ type: 'list', items, ordered, ...(ordered && start > 1 ? { start } : {}) }, items.join('').length);
    list.start += items.length;
    list.items = [];
  };

  const add = (block: ArticleBlock) => {
    // A block inside a list item splits the list around it.
    pushListItems();
    push(block, 'text' in block ? block.text.length : 0);
  };

  const addParagraph = (text: string) => add({ type: 'paragraph', text });
  const container: TextMode = { emit: addParagraph };
  const paragraph: TextMode = { emit: addParagraph, deferImages: true };
  const tableRow: TextMode = { emit: addParagraph, deferImages: true, joinBlocks: true };

  const listItem = (): TextMode => {
    let started = false;
    return {
      deferImages: true,
      joinBlocks: true,
      emit: (text) => {
        // Text after a nested block continues the item and must not take the next number.
        if (started || !list) addParagraph(text);
        else list.items.push(text);
        started = true;
      },
    };
  };

  let mode = container;
  let text = '';
  let images: ArticleBlock[] = [];

  const flush = () => {
    const runs = mode.joinBlocks ? [text] : text.split(/\n\s*\n/);
    const pendingImages = images;
    text = '';
    images = [];
    runs.map(cleanArticleText).filter(Boolean).forEach(mode.emit);
    pendingImages.forEach(add);
  };

  const withMode = (next: TextMode, visitContent: () => void) => {
    flush();
    const previous = mode;
    mode = next;
    visitContent();
    flush();
    mode = previous;
  };

  const visitChildren = (element: Element) => {
    const children = Array.from(element.childNodes);
    if (tagOf(element) === 'figure' && element.querySelector('img')) {
      children.sort((a, b) => Number(tagOf(a) === 'figcaption') - Number(tagOf(b) === 'figcaption'));
    }
    children.forEach(visit);
  };

  const visitList = (element: Element, ordered: boolean) => {
    flush();
    const outermost = !list;
    list ??= { items: [], ordered, start: 1 };
    Array.from(element.childNodes).forEach((child) => withMode(listItem(), () => visit(child)));
    if (!outermost) return;
    pushListItems();
    list = null;
  };

  const visitRow = (row: Element) => {
    const filledCells = Array.from(row.children).filter((cell) => cleanArticleText(cell.textContent ?? ''));
    if (filledCells.length < 2 || row.querySelector(LAYOUT_CONTENT) || /<br[^>]*>\s*<br/i.test(row.innerHTML)) {
      withMode(container, () => visitChildren(row));
      return;
    }
    withMode(tableRow, () => {
      const cells = Array.from(row.childNodes).map((cell) => {
        text = '';
        visit(cell);
        return cleanArticleText(text);
      });
      text = cells.filter(Boolean).join(' | ');
    });
  };

  const visit = (node: Node) => {
    if (node.nodeType === 3) {
      text += (node.textContent ?? '').replace(/\s+/g, ' ');
      return;
    }
    if (node.nodeType !== 1) return;

    const element = node as Element;
    const tag = tagOf(element);
    if (tag === 'br') {
      // Two line breaks in a row separate paragraphs, see `flush`.
      text += '\n';
    } else if (tag === 'math') {
      text += element.textContent ?? '';
    } else if (tag === 'img') {
      const src = imageUrl(element, baseUrl);
      if (!src) return;
      images.push({ type: 'image', src, alt: cleanArticleText(element.getAttribute('alt') ?? '') });
      if (!mode.deferImages) flush();
    } else if (tag === 'pre') {
      flush();
      const code = codeText(element).replace(/\r\n?/g, '\n').replace(/^(?:[^\S\n]*\n)+/, '').trimEnd();
      if (code) add({ type: 'code', text: code });
      Array.from(element.querySelectorAll('img')).forEach(visit);
    } else if (tag === 'ul' || tag === 'ol') {
      visitList(element, tag === 'ol');
    } else if (tag === 'tr') {
      visitRow(element);
    } else if (tag === 'figcaption') {
      withMode(paragraph, () => visitChildren(element));
    } else if (INLINE_TAGS.has(tag) || (mode.deferImages && /[-:]/.test(tag))) {
      // Custom elements inside a sentence are inline; elsewhere they may hold whole paragraphs.
      visitChildren(element);
    } else if (mode.joinBlocks) {
      text += ' ';
      visitChildren(element);
      text += ' ';
    } else if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag.slice(1));
      withMode({
        emit: (heading) => add({ type: 'heading', text: heading, level }), deferImages: true, joinBlocks: true,
      }, () => visitChildren(element));
    } else if (tag === 'blockquote') {
      withMode({
        emit: (quote) => add({ type: 'quote', text: quote }), deferImages: true, joinBlocks: true,
      }, () => visitChildren(element));
    } else {
      withMode(tag === 'p' ? paragraph : mode, () => visitChildren(element));
    }
  };

  visitChildren(document.body);
  flush();
  return blocks;
}

export function nullableArticleText(value: string | null | undefined): string | null {
  const text = cleanArticleText(value ?? '');
  return text || null;
}

export function cleanArticleText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function removeInvisibleContent(document: Document) {
  document.querySelectorAll(EXCLUDED).forEach((element) => element.remove());
  document.querySelectorAll('[style]').forEach((element) => {
    if (/display\s*:\s*none/i.test(element.getAttribute('style') ?? '')) element.remove();
  });
  // Zoom buttons and hidden links often wrap real images. Text that is only hidden from
  // assistive technology is decorative, unless it has whole paragraphs.
  document.querySelectorAll('button, [aria-hidden="true"]').forEach((element) => {
    if (tagOf(element) === 'img' || (tagOf(element) !== 'button' && element.querySelector('p'))) return;
    element.replaceWith(...Array.from(element.querySelectorAll('img')));
  });
}

function codeText(node: Node): string {
  if (node.nodeType === 3) return node.textContent ?? '';
  if (tagOf(node) === 'br') return '\n';
  const text = Array.from(node.childNodes).map(codeText).join('');
  // Some highlighters wrap every line in its own block.
  return ['div', 'p', 'li', 'tr'].includes(tagOf(node)) && !text.endsWith('\n') ? `${text}\n` : text;
}

function tagOf(node: Node): string {
  return node.nodeName.toLowerCase();
}

function imageUrl(image: Element, baseUrl: URL): string | null {
  // `src` of a lazy image is a placeholder.
  for (const name of ['data-src', 'data-original', 'data-lazy-src', 'data-srcset', 'src', 'srcset']) {
    const value = image.getAttribute(name)?.trim();
    // The last `srcset` candidate is usually the largest one.
    const candidate = name.endsWith('srcset') ? value?.split(/,\s+/).at(-1)?.split(/\s+/)[0] : value;
    const url = resolveHttpUrl(candidate, baseUrl);
    if (url) return url;
  }
  return null;
}
