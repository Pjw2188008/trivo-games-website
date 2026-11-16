import { readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const pages = ['index.html', 'unknown/index.html', 'philosophy/index.html', 'unknown/play/index.html'];
const missingImages = new Set();
for (const page of pages) {
  const html = await readFile(resolve('dist', page), 'utf8');
  assert.match(html, /lang="ko"/);
  assert.match(html, /name="viewport"/);
  for (const [, url] of html.matchAll(/(?:href|src)="(\/[^"#]*)"/g)) {
    const path = url.endsWith('/') ? `${url}index.html` : url;
    try { await access(resolve('dist', `.${path}`)); }
    catch {
      if (/\.(png|jpg|webp)$/.test(path)) missingImages.add(path);
      else throw new Error(`${page}: missing route or asset ${url}`);
    }
  }
  console.log(`PASS ${page}: Korean document, viewport, routes and build assets`);
}
assert.match(await readFile('dist/philosophy/index.html', 'utf8'), /WE DARE\. YOU PLAY\./);
assert.match(await readFile('src/scripts/main.js', 'utf8'), /notice\.hidden = false/);
console.log('PASS slogan and preparation-message handler');
if (missingImages.size) console.warn(`PENDING original image files (text fallbacks used): ${[...missingImages].join(', ')}`);
