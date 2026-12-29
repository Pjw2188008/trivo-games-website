import { readFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const pages = ['index.html', 'unknown/index.html', 'philosophy/index.html', 'unknown/play/index.html', 'lighknot/index.html', 'games/lighknot/index.html', 'flipside/index.html', 'flipside/play/index.html'];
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
const intro = await readFile('dist/unknown/index.html', 'utf8');
assert.match(intro, /href="\/unknown\/play\/">게임 시작<\/a>/);
assert.doesNotMatch(intro, /game-notice|웹게임 준비 중|실제 플레이는 아직 제공하지 않습니다/);
const home = await readFile('dist/index.html', 'utf8');
assert.match(home, /class="game-tile" href="\/unknown\/"/);
assert.doesNotMatch(home, /data-inline-game|inline-game-notice/);
const play = await readFile('dist/unknown/play/index.html', 'utf8');
assert.match(play, /src="https:\/\/itch\.io\/embed-upload\/20788718\?color=333333"/);
assert.match(play, /title="UNKNOWN 웹게임"/);
assert.match(play, /allowfullscreen/);
assert.match(play, /width="1600" height="900"/);
assert.doesNotMatch(play, /sandbox|준비 중/);
assert.match(play, /href="https:\/\/trivo-games\.itch\.io\/unknown" target="_blank" rel="noopener noreferrer"/);
console.log('PASS main → introduction → play route, exact official embed, fullscreen and fallback link');
assert.match(home, /class="game-tile" href="\/lighknot\/"/);
assert.match(home, /class="game-tile" href="\/flipside\/"/);
assert.match(await readFile('dist/flipside/index.html', 'utf8'), /href="\/flipside\/play\/">게임 시작<\/a>/);
const flipside = await readFile('dist/flipside/play/index.html', 'utf8');
assert.match(flipside, /src="https:\/\/itch\.io\/embed-upload\/21538868\?color=333333"/);
assert.match(flipside, /title="FLIPSIDE 웹게임"/);
assert.match(flipside, /width="640" height="380"/);
assert.match(flipside, /allowfullscreen/);
assert.doesNotMatch(flipside, /sandbox/);
assert.match(flipside, /href="https:\/\/trivo-games\.itch\.io\/flipside" target="_blank" rel="noopener noreferrer"/);
console.log('PASS FLIPSIDE navigation, official embed, 640 x 380, fullscreen and fallback');
assert.match(await readFile('dist/lighknot/index.html', 'utf8'), /href="\/games\/lighknot\/">게임 시작<\/a>/);
const manifest = JSON.parse(await readFile('public/games/lighknot/build-manifest.json', 'utf8'));
for (const file of manifest.files) {
  const content = await readFile(resolve('dist/games/lighknot', file.path));
  assert.equal(content.length, file.bytes, `${file.path}: original size`);
  assert.equal(createHash('sha256').update(content).digest('hex'), file.sha256, `${file.path}: original content`);
}
console.log(`PASS Lighknot routes and ${manifest.files.length} original game files preserved byte for byte`);
if (missingImages.size) console.warn(`PENDING original image files (text fallbacks used): ${[...missingImages].join(', ')}`);
