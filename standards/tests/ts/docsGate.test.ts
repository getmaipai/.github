// One fixture test per docs-gate rule id, plus the negative tests: a bad page fails the check,
// a baselined violation passes with a count, a stale baseline entry fails, a file with no front matter is skipped.
import { afterAll, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { evaluate, findSiteStars, publishable, RULES } from '../../bin/docs-gate.ts';

const CORE = resolve(import.meta.dir, '..', '..', '..');
const GATE = join(CORE, 'standards', 'bin', 'docs-gate.ts');
const made: string[] = [];
afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

const front = (type: string, audience: string, extra = '') => `---\ntitle: "T"\ntype: ${type}\naudience: ${audience}\n${extra}---\n`;
const SUMMARY = 'This page says one thing in a few plain words so a reader can stop here.';
const good = (type = 'how-to', audience = 'developer') => `${front(type, audience)}# Title\n\n${SUMMARY}\n\n## One\n\nBody text here.\n`;

function repo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'docs-gate-'));
  made.push(root);
  for (const [p, c] of Object.entries(files)) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), c); }
  return root;
}
const rulesOf = (files: Record<string, string>, path = 'docs/p.md') => evaluate(repo(files), CORE)[path] ?? [];
const page = (content: string) => rulesOf({ 'docs/p.md': content });
const filler = (n: number) => Array.from({ length: n }, () => 'word').join(' ');

describe('a good page', () => {
  test('developer and user pages pass clean', () => {
    expect(page(good())).toEqual([]);
    expect(page(good('how-to', 'user'))).toEqual([]);
  });
});

describe('one test per rule id', () => {
  test('type', () => expect(page(front('essay', 'developer') + `# T\n\n${SUMMARY}\n`)).toContain('type'));
  test('type missing', () => expect(page(`---\naudience: user\n---\n# T\n\n${SUMMARY}\n`)).toContain('type'));
  test('audience', () => expect(page(front('how-to', 'everyone') + `# T\n\n${SUMMARY}\n`)).toContain('audience'));
  test('one-h1', () => expect(page(good() + '\n# Second\n')).toContain('one-h1'));
  test('summary-missing', () => expect(page(front('how-to', 'developer') + '# T\n\n## Straight to a heading\n\nText.\n')).toContain('summary-missing'));
  test('summary-long', () => expect(page(front('how-to', 'developer') + `# T\n\n${filler(61)}\n`)).toContain('summary-long'));
  test('length (developer over 800)', () => expect(page(good() + `\n${filler(800)}\n`)).toContain('length'));
  test('length: reference is exempt', () => expect(page(good('reference') + `\n${filler(1200)}\n`)).not.toContain('length'));
  test('length: 800 words or fewer passes', () => expect(page(good() + `\n${filler(700)}\n`)).not.toContain('length'));
  test('heading-skip', () => expect(page(good() + '\n#### Deep\n\ntext\n')).toContain('heading-skip'));
  test('link-text', () => expect(page(good() + '\n[here](https://example.com/a)\n')).toContain('link-text'));
  test('link-text: bare URL as text', () => expect(page(good() + '\n[https://example.com/a](https://example.com/a)\n')).toContain('link-text'));
  test('link-duplicate', () => expect(page(good() + '\n[Setup](https://example.com/a) and [Setup](https://example.com/b)\n')).toContain('link-duplicate'));
  test('link-duplicate: anchors on one page are fine', () => expect(page(good() + '\n[Setup](#a) and [Setup](#b)\n')).not.toContain('link-duplicate'));
  test('link-dead', () => expect(page(good() + '\n[Missing page](gone.md)\n')).toContain('link-dead'));
  test('link-dead: an existing file passes', () => expect(rulesOf({ 'docs/p.md': good() + '\n[Other page](q.md)\n', 'docs/q.md': 'x' })).not.toContain('link-dead'));
  test('em-dash', () => expect(page(good() + '\nA thing — another.\n')).toContain('em-dash'));
  test('em-dash: the allow marker exempts a line that names the rule', () => expect(page(good() + '\nNo — here. <!-- prose-lint: allow -->\n')).not.toContain('em-dash'));
  test('emoji', () => expect(page(good() + '\nDone ✅\n')).toContain('emoji'));
  test('filler-word', () => expect(page(good() + '\nWe leverage things.\n')).toContain('filler-word'));
  test('user-length (user over 900)', () => expect(page(good('how-to', 'user') + `\n${filler(900)}\n`)).toContain('user-length'));
  test('user-length: a reference tour is exempt', () => expect(page(good('reference', 'user') + `\n${filler(1200)}\n`)).not.toContain('user-length'));
  test('user-jargon: a setting key', () => expect(page(good('how-to', 'user') + '\nChange stack.engines.default to a new value.\n')).toContain('user-jargon'));
  test('user-jargon: an internal ticket ID', () => expect(page(good('how-to', 'user') + '\nThis was fixed in HUB-CHAT-12.\n')).toContain('user-jargon'));
  test('user-jargon: paths, commands and API are allowed', () => expect(page(good('how-to', 'user') + '\nRun `curl -fsSL x | bash`, open /admin/ and copy the API key from stack.log.\n')).not.toContain('user-jargon'));
  test('user-wording', () => expect(page(good('how-to', 'user') + '\nClick on Save to enable it.\n')).toContain('user-wording'));
  test('user-exclaim', () => expect(page(good('how-to', 'user') + '\nYou are done!\n')).toContain('user-exclaim'));
  test('user-wording: a link target with user/ in the path is not wording', () => expect(rulesOf({ 'docs/p.md': good('how-to', 'user') + '\nSee [Install](user/install.md) and ![Admin page](images/user/admin.png).\n', 'docs/user/install.md': 'x', 'docs/images/user/admin.png': 'x' })).toEqual([]));
  test('user-wording: the visible text "the user" still fails', () => expect(page(good('how-to', 'user') + '\nAsk [the user](https://example.com/g) to sign in.\n')).toContain('user-wording'));
  test('user-wording: a bare web address with user in it is not wording', () => expect(page(good('how-to', 'user') + '\nOpen https://example.com/user/setup to start.\n')).not.toContain('user-wording'));
  test('user-wording: a reference-style link definition and an HTML href are not wording', () => expect(rulesOf({ 'docs/p.md': good('how-to', 'user') + '\nSee [Install][i] or <a href="user/install.md">Install again</a>.\n\n[i]: user/install.md\n', 'docs/user/install.md': 'x' })).toEqual([]));
  test('user-jargon: a setting key in a link target is not prose', () => expect(page(good('how-to', 'user') + '\n[Engine docs](https://example.com/stack.engines.default).\n')).not.toContain('user-jargon'));
  test('user-jargon: a setting key in the visible link text still fails', () => expect(page(good('how-to', 'user') + '\n[Set stack.engines.default](https://example.com/a).\n')).toContain('user-jargon'));
  test('filler-word: a link target with a filler word in the path is not prose', () => expect(page(good() + '\n[Engine notes](https://example.com/robust-engines).\n')).not.toContain('filler-word'));
  test('user rules do not apply to a developer page', () => expect(page(good() + '\nSimply click on it!\n')).not.toContain('user-wording'));
});

describe('README rules', () => {
  const blocks = (name = 'MaiPai Stack') => `## Documentation\n\n- [User docs](docs/u.md)\n\n## How it was built\n\n${name} was built with the help of AI. All code is tested and scanned before release.\n\n## Sponsor\n\nMaiPai is free and open source. Sponsorships pay for the hardware and time it takes to build and test it. [Sponsor on GitHub](https://github.com/sponsors/JesseWebDotCom).\n\n<details>\n<summary>Legal notice</summary>\n\nMaiPai is open-source software for personal, self-hosted, non-commercial use by you and your household. It is not affiliated with, endorsed by, or sponsored by any platform it can connect to. All product names and trademarks belong to their respective owners. You are responsible for complying with the terms and laws that apply to you and the services you access.\n\n</details>\n\nCode and documentation are licensed under [AGPL-3.0](LICENSE).\n`;
  const head = '### A private AI.\n\n[Documentation](docs/u.md) · [Install](docs/u.md#install) · [Releases](https://example.com/r) · [Sponsor](https://github.com/sponsors/JesseWebDotCom)\n\nA short pitch.\n\n![The home screen with three rooms listed](docs/images/home.png)\n\n';
  const readme = (mid = '', tail = blocks()) => head + mid + tail;
  const r = (text: string) => rulesOf({ 'README.md': text, 'docs/u.md': 'x', 'docs/images/home.png': 'x', LICENSE: 'x' }, 'README.md');

  test('a model README passes', () => expect(r(readme())).toEqual([]));
  test('readme-length', () => expect(r(readme('\n' + 'line\n\n'.repeat(90)))).toContain('readme-length'));
  test('readme-image: no picture at all', () => expect(r(readme().replace(/!\[[^\n]*\n/, ''))).toContain('readme-image'));
  test('readme-image: an image with empty alt does not count', () => expect(r(readme().replace('![The home screen with three rooms listed]', '![]'))).toContain('readme-image'));
  test('readme-image: a badge alone does not count', () => expect(r(readme().replace(/!\[[^\n]*\n/, '![Build](https://img.shields.io/x)\n'))).toContain('readme-image'));
  test('readme-image: an HTML img with alt, or a picture element, counts', () => {
    expect(r(readme().replace(/!\[[^\n]*\n/, '<img src="docs/images/home.png" alt="The home screen" width="600">\n'))).not.toContain('readme-image');
    expect(r(readme().replace(/!\[[^\n]*\n/, '<picture><source srcset="d.png"><img src="l.png" alt="Dashboard"></picture>\n'))).not.toContain('readme-image');
  });
  test('readme-image: an HTML img without alt does not count', () => expect(r(readme().replace(/!\[[^\n]*\n/, '<img src="docs/images/home.png">\n'))).toContain('readme-image'));
  test('readme-image: an image inside a code fence does not count', () => expect(r(readme().replace(/!\[[^\n]*\n/, '```\n![x](y.png)\n```\n'))).toContain('readme-image'));
  test('readme-image: a logo alone does not count', () => {
    expect(r(readme().replace(/!\[[^\n]*\n/, '![MaiPai logo](docs/images/logo.svg)\n'))).toContain('readme-image');
    expect(r(readme().replace(/!\[[^\n]*\n/, '![MaiPai](docs/images/brand/mark.png)\n<img src="docs/images/icon.png" alt="App">\n'))).toContain('readme-image');
  });
  test('readme-image: a logo plus a screenshot passes; a GIF and a diagram pass', () => {
    const logo = '![MaiPai logo](docs/images/logo.svg)\n';
    expect(r(readme().replace(/!\[[^\n]*\n/, logo + '![The home screen](docs/images/home.png)\n'))).not.toContain('readme-image');
    expect(r(readme().replace(/!\[[^\n]*\n/, logo + '![A short recording of pairing](docs/images/pair.gif)\n'))).not.toContain('readme-image');
    expect(r(readme().replace(/!\[[^\n]*\n/, logo + '![How the hub and the robot connect](docs/images/arch.svg)\n'))).not.toContain('readme-image');
  });
  test('readme-images',  () => expect(r(readme('![a](a.png)\n![b](b.png)\n![c](c.png)\n'))).toContain('readme-images'));
  test('readme-badges', () => expect(r(readme('![a](https://img.shields.io/1)\n![b](https://img.shields.io/2)\n![c](https://img.shields.io/3)\n![d](https://img.shields.io/4)\n![e](https://img.shields.io/5)\n'))).toContain('readme-badges'));
  test('readme-stars', () => expect(r(readme('[![Stars](https://api.star-history.com/svg?repos=x/y)](https://star-history.com)\n'))).toContain('readme-stars'));
  test('readme-links (no Sponsor in the link row)', () => expect(r(readme().replace(' · [Sponsor](https://github.com/sponsors/JesseWebDotCom)', ''))).toContain('readme-links'));
  test('readme-blocks: a missing block', () => expect(r(readme('', blocks().replace(/## Sponsor[\s\S]*?<details>/, '<details>')))).toContain('readme-blocks'));
  test('readme-blocks: reworded legal notice', () => expect(r(readme('', blocks().replace('for personal', 'for any')))).toContain('readme-blocks'));
  test('readme-blocks: out of order', () => {
    const b = blocks();
    const swapped = b.replace('## How it was built', '## TMP').replace('## Sponsor', '## How it was built').replace('## TMP', '## Sponsor');
    expect(r(readme('', swapped))).toContain('readme-blocks');
  });
  test('readme-blocks: the licence line is not last', () => expect(r(readme('', blocks() + '\nExtra line.\n'))).toContain('readme-blocks'));
  test('em-dash and links apply to a README', () => expect(r(readme('A — B and [here](x)\n'))).toEqual(expect.arrayContaining(['em-dash', 'link-text'])));
  test('user rules do not apply to a README', () => expect(r(readme('Just click on it and we enable it!\n'))).not.toContain('user-wording'));
});

describe('readme-image on the docs home page', () => {
  const home = (extra: string) => `# Docs\n\nWelcome to the docs.\n${extra}`;
  const ids = (files: Record<string, string>) => rulesOf(files, 'docs/index.md');
  test('docs/index.md with no picture fails, even without front matter', () => expect(ids({ 'docs/index.md': home('') })).toContain('readme-image'));
  test('docs/index.md with a described picture passes', () => expect(ids({ 'docs/index.md': home('\n![The dashboard with one room open](images/dash.png)\n'), 'docs/images/dash.png': 'x' })).not.toContain('readme-image'));
  test('a repo with no docs/index.md is not checked for a home page', () => expect(evaluate(repo({ 'docs/p.md': good() }), CORE)['docs/index.md']).toBeUndefined());
  test('a baselined docs/index.md passes the CLI', () => {
    const root = repo({ 'docs/index.md': home(''), 'docs/.docs-gate-baseline.json': JSON.stringify({ 'docs/index.md': ['readme-image'] }) });
    expect(Bun.spawnSync(['bun', GATE, root]).exitCode).toBe(0);
  });
});

describe('site-home-image', () => {
  const PAGE = 'docs/site/src/app/page.tsx';
  const tsx = (body: string) => `export default function Home() {\n  return (<main>\n    <h1>MaiPai</h1>\n${body}\n  </main>);\n}\n`;
  const ids = (files: Record<string, string>) => rulesOf(files, PAGE);
  test('a landing page with only a logo fails', () => expect(ids({ [PAGE]: tsx('<img src="/logo.svg" alt="MaiPai logo" />') })).toContain('site-home-image'));
  test('a landing page with no image fails', () => expect(ids({ [PAGE]: tsx('') })).toContain('site-home-image'));
  test('a landing page with a screenshot passes', () => expect(ids({ [PAGE]: tsx('<img src="/shots/home.png" alt="The home screen with three rooms" />') })).not.toContain('site-home-image'));
  test('a landing page with a GIF in an Image component passes', () => expect(ids({ [PAGE]: tsx('<Image src="/shots/pair.gif" alt={t.pairAlt} width={800} height={600} />') })).not.toContain('site-home-image'));
  test('a repo with no landing source is not checked', () => expect(evaluate(repo({ 'docs/p.md': good() }), CORE)[PAGE]).toBeUndefined());
  test('a built home page given with --site-html is checked', () => {
    const root = repo({ 'docs/p.md': good(), 'out/index.html': '<html><img src="logo.svg" alt="Logo"></html>', 'out2/index.html': '<html><img src="s.png" alt="Screenshot of the app"></html>' });
    expect(evaluate(root, CORE, ['out/index.html', 'out2/index.html'])).toEqual({ 'out/index.html': ['site-home-image'] });
  });
  test('baselined landing page passes the CLI; a clean repo with --site-html fails on a logo-only build', () => {
    const base = repo({ [PAGE]: tsx(''), 'docs/.docs-gate-baseline.json': JSON.stringify({ [PAGE]: ['site-home-image'] }) });
    expect(Bun.spawnSync(['bun', GATE, base]).exitCode).toBe(0);
    const built = repo({ 'out/index.html': '<img src="logo.png" alt="Logo">' });
    expect(Bun.spawnSync(['bun', GATE, built, '--site-html', 'out/index.html']).exitCode).toBe(1);
  });
});

describe('site-stars', () => {
  test('a star button or stargazer lookup in a site source fails', () => {
    const root = repo({
      'docs/site/src/kit/stars.ts': 'export const x = 1;',
      'docs/site/src/kit/blocks.tsx': '<a className="btn star">Star</a>',
      'docs/site/src/ok.tsx': '<a href="/docs">Docs</a>',
      'src/app.ts': 'const stargazers = 1;',
    });
    expect(findSiteStars(root, ['docs/site/src/kit/stars.ts', 'docs/site/src/kit/blocks.tsx', 'docs/site/src/ok.tsx', 'src/app.ts']))
      .toEqual(['docs/site/src/kit/stars.ts', 'docs/site/src/kit/blocks.tsx']);
    expect(evaluate(root, CORE)['docs/site/src/kit/blocks.tsx']).toContain('site-stars');
  });
  test('a lookup in a fixture is ignored', () => expect(findSiteStars('/x', ['standards/tests/site/a.ts'])).toEqual([]));
});

describe('which files are pages', () => {
  test('a file with no front matter is a log: never gated', () => {
    expect(evaluate(repo({ 'docs/log.md': `# Design log\n\n${filler(5000)} — ✅ [here](gone.md)\n` }), CORE)).toEqual({});
  });
  test('front matter with a title only is not a page', () => expect(evaluate(repo({ 'docs/a.md': '---\ntitle: A\n---\n# A\n' }), CORE)).toEqual({}));
  test('publishable: no front matter is refused', () => {
    const d = repo({ 'a.md': '# A\n', 'b.md': good() });
    expect(publishable(join(d, 'a.md')).ok).toBe(false);
    expect(publishable(join(d, 'b.md')).ok).toBe(true);
  });
});

describe('the command line and the baseline', () => {
  const run = (root: string, ...args: string[]) => Bun.spawnSync(['bun', GATE, root, ...args], { stdout: 'pipe', stderr: 'pipe' });
  const bad = () => repo({ 'docs/p.md': front('how-to', 'developer') + '# T\n\n## Heading first\n\nx\n', 'docs/ok.md': good() });

  test('a bad page fails the check', () => {
    const res = run(bad());
    expect(res.exitCode).toBe(1);
    expect(res.stderr.toString()).toContain('docs/p.md: summary-missing');
  });
  test('a good repo passes', () => expect(run(repo({ 'docs/ok.md': good() })).exitCode).toBe(0));
  test('a baselined violation passes and prints a count; a new one fails', () => {
    const root = bad();
    expect(run(root, '--write-baseline').exitCode).toBe(0);
    const res = run(root);
    expect(res.exitCode).toBe(0);
    expect(res.stdout.toString()).toContain('1 known violation');
    writeFileSync(join(root, 'docs/p.md'), front('how-to', 'developer') + '# T\n\n## Heading first\n\nx — y\n');
    const again = run(root);
    expect(again.exitCode).toBe(1);
    expect(again.stderr.toString()).toContain('em-dash');
  });
  test('a baseline entry that no longer applies fails', () => {
    const root = bad();
    run(root, '--write-baseline');
    writeFileSync(join(root, 'docs/p.md'), good());
    const res = run(root);
    expect(res.exitCode).toBe(1);
    expect(res.stderr.toString()).toContain('no longer exist');
    expect(run(root, '--shrink').exitCode).toBe(0);
    expect(run(root).exitCode).toBe(0);
  });
  test('the baseline is written once', () => {
    const root = bad();
    run(root, '--write-baseline');
    expect(run(root, '--write-baseline').exitCode).toBe(1);
  });
  test('--publishable refuses a log', () => {
    const d = repo({ 'log.md': '# Log\n' });
    expect(Bun.spawnSync(['bun', GATE, '--publishable', join(d, 'log.md')]).exitCode).toBe(1);
  });
});

test('every rule id has a test above', () => {
  const src = Bun.file(import.meta.path).text();
  return src.then((t) => { for (const id of RULES) expect(t).toContain(`'${id}'`); });
});
