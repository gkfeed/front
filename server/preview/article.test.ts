import { describe, expect, it, vi } from 'vitest';

import { createDetachedRequestExecutionContext } from '../application/requestExecutionContext.js';
import { fetchHtml } from './pageFetcher.js';
import { fetchArticle } from './article.js';
import { extractBlocks } from './articleBlockParser.js';

vi.mock('./pageFetcher.js', () => ({ fetchHtml: vi.fn() }));

describe('fetchArticle', () => {
  it('extracts readable Trashbox-style content into safe structured blocks', async () => {
    vi.mocked(fetchHtml).mockResolvedValue({
      url: new URL('https://trashbox.ru/link/cloudflare-os'),
      html: `<!doctype html><html><head>
        <title>Cloudflare OS</title>
        <meta name="author" content="Svidetel">
      </head><body>
        <nav>Новости Смартфоны Игры</nav>
        <article>
          <h1>Представлена Cloudflare OS</h1>
          <div id="div_text_content_214110">
            <p><script>postload(function(){ add_photo(214110, 0, 0, '/images/inline.webp'); });</script>
              Компания Cloudflare представила открытую платформу для создания приложений и автоматизированных рабочих процессов.
              <img src="/images/inline.webp" alt="Встроенная иллюстрация">
            </p>
            <h2>Возможности платформы</h2>
            <ul><li>Создание документов</li><li>Автоматизация задач</li></ul>
            <img src="/images/cloudflare.webp" alt="Интерфейс Cloudflare OS" width="1200" height="675">
            <p>Исходный код опубликован на GitHub и доступен разработчикам для свободного использования и модификации.</p>
          </div>
        </article>
        <aside>Самое обсуждаемое сегодня</aside>
      </body></html>`,
    });

    const article = await fetchArticle(
      'https://trashbox.ru/link/cloudflare-os',
      createDetachedRequestExecutionContext(),
    );

    expect(article).toMatchObject({
      url: 'https://trashbox.ru/link/cloudflare-os',
      title: 'Cloudflare OS',
      byline: 'Svidetel',
    });
    expect(article.blocks).toContainEqual({
      type: 'list',
      ordered: false,
      items: ['Создание документов', 'Автоматизация задач'],
    });
    expect(article.blocks).toContainEqual({
      type: 'image',
      src: 'https://trashbox.ru/images/cloudflare.webp',
      alt: 'Интерфейс Cloudflare OS',
    });
    expect(article.blocks).toContainEqual({
      type: 'image',
      src: 'https://trashbox.ru/images/inline.webp',
      alt: 'Встроенная иллюстрация',
    });
    expect(JSON.stringify(article.blocks)).not.toContain('Самое обсуждаемое');
    expect(JSON.stringify(article.blocks)).not.toContain('postload');
    expect(JSON.stringify(article.blocks)).not.toContain('add_photo');
  });

  it('drops image URLs that could target the reader local network', async () => {
    vi.mocked(fetchHtml).mockResolvedValue({
      url: new URL('https://example.com/article'),
      html: `<!doctype html><html><head><title>Safe article</title></head><body>
        <article>
          <p>This article contains enough readable text for the preview response to be accepted.
            It also has more explanatory prose so Readability does not reject the fixture.
            <img src="http://192.168.1.1/admin" alt="Router">
            <img src="http://localhost/status" alt="Local service">
            <img src="https://cdn.example.com/public.jpg" alt="Public image">
          </p>
        </article>
      </body></html>`,
    });

    const article = await fetchArticle(
      'https://example.com/article',
      createDetachedRequestExecutionContext(),
    );

    expect(article.blocks).toContainEqual({
      type: 'image',
      src: 'https://cdn.example.com/public.jpg',
      alt: 'Public image',
    });
    expect(JSON.stringify(article.blocks)).not.toContain('192.168.1.1');
    expect(JSON.stringify(article.blocks)).not.toContain('localhost');
  });
});

const FILLER = 'This opening paragraph has enough readable prose, with commas, for the extractor to accept the page as an article. '
  + 'It continues with another sentence, so the text is long enough to pass every length threshold.';

const paragraph = (text: string) => ({ type: 'paragraph', text });
const image = (name: string, alt = '') => ({ type: 'image', src: `https://example.com/${name}`, alt });
const list = (items: string[], ordered = false) => ({ type: 'list', items, ordered });

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

describe.each([
  ['Readability', (html: string) => `<article><p>${FILLER}</p>${html}<p>${FILLER}</p></article>`],
  ['Trashbox', (html: string) => `<article><p>${FILLER}</p><div id="div_text_content_1"><p>${FILLER}</p>${html}<p>${FILLER}</p></div></article>`],
])('article content on the %s path', (_path, wrap) => {
  async function blocksOf(html: string) {
    vi.mocked(fetchHtml).mockResolvedValue({
      url: new URL('https://example.com/article'),
      html: `<!doctype html><html><head><title>Story</title></head><body>${wrap(html)}</body></html>`,
    });
    const { blocks } = await fetchArticle('https://example.com/article', createDetachedRequestExecutionContext());
    expect(blocks[0]).toEqual(paragraph(FILLER));
    expect(blocks.at(-1)).toEqual(paragraph(FILLER));
    return blocks.slice(1, -1);
  }

  it.each<[string, string, unknown[]]>([
    ['keeps code with its line breaks and indentation',
      '<p>Run <code>npm  ci</code> first.</p><pre><code>\nif (a &lt; b) {\n  <span>run</span>();\n\n\treturn;\n}\n</code></pre>',
      [paragraph('Run npm ci first.'), { type: 'code', text: 'if (a < b) {\n  run();\n\n\treturn;\n}' }]],
    ['keeps table rows and skips empty ones',
      '<table><caption>Prices</caption><thead><tr><th>Name</th><th>Price</th></tr></thead><tbody><tr><td>Phone<br>Pro</td><td><p>100</p></td></tr><tr><td></td><td> </td></tr></tbody></table>',
      [paragraph('Prices'), paragraph('Name | Price'), paragraph('Phone Pro | 100')]],
    ['shows a caption after its image',
      '<figure><figcaption>The <b>new</b> phone</figcaption><img src="/phone.jpg" alt="Phone"></figure>',
      [image('phone.jpg', 'Phone'), paragraph('The new phone')]],
    ['separates nested list items',
      '<ul><li>Один<ul><li>Вложенный</li><li>Второй</li></ul></li><li>Два</li></ul>',
      [list(['Один', 'Вложенный', 'Второй', 'Два'])]],
    ['keeps terms and definitions',
      '<dl><dt>Term</dt><dd>Meaning</dd></dl>',
      [paragraph('Term'), paragraph('Meaning')]],
    ['keeps images in lists and headings',
      '<h3>Head<img src="/h.jpg"></h3><ul><li><img src="/li.jpg"> Item</li></ul>',
      [{ type: 'heading', text: 'Head', level: 3 }, image('h.jpg'), list(['Item']), image('li.jpg')]],
    ['does not glue words around line breaks',
      '<p>First<br>second</p>',
      [paragraph('First second')]],
    ['prefers the real address of a lazy image and ignores its noscript copy',
      `<p>Look<img src="${PIXEL}" data-src="/real.jpg" alt="Real"><noscript><img src="/real.jpg" alt="Real"></noscript><img src="/blank.gif" data-src="/second.jpg"></p>`,
      [paragraph('Look'), image('real.jpg', 'Real'), image('second.jpg')]],
  ])('%s', async (_name, html, expected) => {
    expect(await blocksOf(html)).toEqual(expected);
  });

  it('keeps every piece of text once and in order', async () => {
    const blocks = await blocksOf(`<div>w1 <b>w2</b> w3<p>w4 <i>w5</i></p>w6</div>
      <section>w7<div>w8</div><x-note>w9</x-note></section>
      <blockquote><p>w10</p><p>w11</p></blockquote>
      <ol><li><p>w12</p><pre>w13</pre><p>w14</p></li><li>w15</li></ol>
      <table><tr><td>w16</td><td>w17</td></tr></table>
      <figure><img src="/a.jpg"><figcaption>w18</figcaption></figure>`);
    expect(JSON.stringify(blocks).match(/w\d+/g)).toEqual(Array.from({ length: 18 }, (_, index) => `w${index + 1}`));
  });
});

describe('extractBlocks', () => {
  const parse = (html: string) => extractBlocks(html, new URL('https://example.com/article'));

  it.each<[string, string, unknown[]]>([
    ['splits direct text at blank lines and images',
      'One <a href="#">link</a>.<br>Same.<br> <br>Two.<br><img src="/a.jpg"><br>Three.',
      [paragraph('One link. Same.'), paragraph('Two.'), image('a.jpg'), paragraph('Three.')]],
    ['keeps one paragraph around inline images and custom elements',
      '<p>One <img src="/a.jpg"> two<x-term>s</x-term>.</p>',
      [paragraph('One twos.'), image('a.jpg')]],
    ['separates paragraphs inside one quote',
      '<blockquote><p>One</p><p>Two</p></blockquote>',
      [{ type: 'quote', text: 'One Two' }]],
    ['continues numbering after code inside a step',
      '<ol><li>Install<pre>npm ci</pre>and wait</li><li>Run</li></ol>',
      [list(['Install'], true), { type: 'code', text: 'npm ci' }, paragraph('and wait'),
        { ...list(['Run'], true), start: 2 }]],
    ['keeps lines of code wrapped in blocks',
      '<pre><div>one</div><div></div><div>  two<br>three</div></pre>',
      [{ type: 'code', text: 'one\n\n  two\nthree' }]],
    ['keeps the structure of a layout table',
      '<table><tr><td>Menu</td><td><h2>Title</h2><p>One</p><p>Two<img src="/a.jpg"></p><table><tr><td>a</td><td>b</td></tr></table></td></tr></table>',
      [paragraph('Menu'), { type: 'heading', text: 'Title', level: 2 }, paragraph('One'), paragraph('Two'),
        image('a.jpg'), paragraph('a | b')]],
    ['splits a layout cell at blank lines',
      '<table><tr><td>Menu</td><td>One<br><br>Two</td></tr></table>',
      [paragraph('Menu'), paragraph('One'), paragraph('Two')]],
    ['keeps images in data rows',
      '<table><tr><td><img src="/a.jpg">Phone</td><td>100</td></tr></table>',
      [paragraph('Phone | 100'), image('a.jpg')]],
    ['drops hidden and interactive content',
      `<blockquote>Text<div hidden>x</div><div style="color:red; display: none">x</div><span aria-hidden="true">x</span><noscript>x</noscript>
        <nav>x</nav><button>x</button><label>x</label><select><option>x</option></select><textarea>x</textarea>
        <iframe>x</iframe><svg><title>x</title></svg><template>x</template></blockquote>`,
      [{ type: 'quote', text: 'Text' }]],
    ['keeps images in zoom buttons and hidden links',
      '<button>Zoom <img src="/a.jpg"></button><a aria-hidden="true"><img src="/b.jpg"></a>',
      [image('a.jpg'), image('b.jpg')]],
    ['keeps paragraphs that are hidden only from assistive technology',
      '<div aria-hidden="true"><p>Text</p></div>',
      [paragraph('Text')]],
    ['falls back to src when the lazy address is unusable',
      '<img src="/a.jpg" data-src="data:image/gif;base64,AAAA"><img src="/b.jpg" data-original="http://localhost/x">',
      [image('a.jpg'), image('b.jpg')]],
    ['reads lazy addresses from other attributes',
      `<img src="/blank.gif" data-original="/a.jpg"><img src="/blank.gif" data-lazy-src="/b.jpg">
        <img src="${PIXEL}" data-srcset="/c-1.jpg 1x, /c-2.jpg 2x"><img srcset="/d-1.jpg 320w, /d-2.jpg 640w">`,
      [image('a.jpg'), image('b.jpg'), image('c-2.jpg'), image('d-2.jpg')]],
  ])('%s', (_name, html, expected) => {
    expect(parse(html)).toEqual(expected);
  });

  it('keeps the block and text limits', () => {
    expect(parse('<div>text</div>'.repeat(2_100))).toHaveLength(2_000);
    const table = `<table>${'<tr><td>a</td><td>b</td></tr>'.repeat(400)}</table>`;
    expect(parse(`${table}<p>The end</p>`).at(-1)).toEqual({ type: 'paragraph', text: 'The end' });
    expect(parse(`<pre>${'a'.repeat(119_999)}</pre>two<div>b</div>`).map((block) => block.type)).toEqual(['code', 'paragraph']);
  });
});
