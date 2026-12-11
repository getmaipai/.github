// @maipai/standards: the docs gate.
//
// Runs the "publish gate" of the doc-standard skill (~/.claude/skills/doc-standard/SKILL.md, section 7) on every
// docs page of a repo and on its root README.md. Called by check-core.sh, so `scripts/check.sh --docs` runs it.
//
// A file under docs/ is a PAGE only if its front matter has `type:` or `audience:`. A file with no such front matter
// is a log, plan, report or bench note: never gated, never published. A page missing either key fails.
// Debt is visible: docs/.docs-gate-baseline.json maps a path to the rules it still breaks. A new violation fails,
// a baselined one prints a count, and a baseline entry that no longer applies fails, so the baseline only shrinks.
//
// Usage (bun):
//   bun docs-gate.ts <repo-root>                 check
//   bun docs-gate.ts <repo-root> --write-baseline  first adoption only: record today's violations (refuses if a baseline exists)
//   bun docs-gate.ts <repo-root> --shrink        drop baseline entries that no longer apply
//   bun docs-gate.ts <repo> --site-html <built-home.html>...   also check a built site home page for a real picture
//   bun docs-gate.ts --publishable <file>...     exit 1 if a file may not be published (no type/audience front matter)
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

export const PAGE_TYPES = ['tutorial', 'how-to', 'reference', 'explanation', 'decision'] as const;
export const AUDIENCES = ['user', 'developer'] as const;
export const RULES = [
  'type', 'audience', 'one-h1', 'summary-missing', 'summary-long', 'length', 'heading-skip', 'link-text',
  'link-duplicate', 'link-dead', 'em-dash', 'emoji', 'filler-word', 'user-length', 'user-jargon', 'user-wording',
  'user-exclaim',
  // README and site rules (docs/STYLE.md)
  'readme-length', 'readme-image', 'site-home-image', 'readme-images', 'readme-badges', 'readme-stars', 'readme-links', 'readme-blocks', 'site-stars',
] as const;

export const BASELINE_PATH = 'docs/.docs-gate-baseline.json';
const SUMMARY_WORDS = 60;       // aim for 40; fail over 60
const DEV_LIMIT = 800;
const USER_LIMIT = 900;
const README_LINES = 160;       // STYLE.md: about 100 to 150 lines; the gate fails past 160
const ALLOW_MARKER = '<!-- prose-lint: allow -->';
const BANNED_LINK_TEXT = /^(click here|here|this|this page|this document|this link|link|read more|more|see more)$/i;
const BANNED_WORDS = /\b(delve|seamless|robust|leverage|empower|streamline|game-changer)\b/i;
// Words Apple's style guide says to avoid in user help (doc-standard skill, "Words to avoid").
const USER_AVOID = /\b(click on|tap on|e\.g\.|i\.e\.|etc\.|and\/or|in order to|via|versus|please|simply|just|let you|lets you|launch|activate|enable|disable|uncheck|hit|hover|toggle|long press|error message|crash|bug|cursor|GUI|whitelist|blacklist|wheelchair-bound|visually impaired|hearing impaired|impaired|handicapped)\b|\bwe\b|\busers?\b(?! (account|name|docs|guide))/i;
const EMOJI = /\p{Extended_Pictographic}/u;
const SITE_STARS = /stargazers|star-history|starhistory|api\.github\.com\/repos\/[^'"`\s]*\/(?:stargazers|stars)|buttons\.github\.io|github-button|octicon-star|\bbtn[ -]star\b|\buseStars\b|\bfetchStars\b|\bstarCount\b|class(?:Name)?=["'][^"']*\bstar-(?:btn|button|count)\b/i;
const SITE_DIR = /(^|\/)(docs-site|site|site-fumadocs|site-[a-z]+|docs\/site[a-z-]*)\//;
const SITE_EXT = /\.(ts|tsx|js|jsx|mjs|astro|mdx|html|vue|svelte)$/;
const SITE_SKIP = /(^|\/)(node_modules|dist|\.next|\.astro|content\/docs|fixtures|tests?)\//;

export type FrontMatter = Record<string, string>;
export type Page = {
  path: string;                       // repo-relative
  kind: 'page' | 'readme';
  front: FrontMatter;
  body: string;                       // without front matter
};

const stripCode = (s: string) => s.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
// Prose only: keep the visible label of a link or image, drop its target, reference definitions, HTML tags (and so their
// href and src attributes), bare web addresses and angle-bracket URLs.
const proseOnly = (s: string) => s
  .replace(/^[ \t]*\[[^\]]+\]:[ \t]*\S+.*$/gm, '')
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/<\/?[a-zA-Z][^>]*>/g, '')
  .replace(/\bhttps?:\/\/[^\s)>]+/g, '');
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

export function splitFrontMatter(raw: string): { front: FrontMatter | null; body: string } {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { front: null, body: raw };
  const front: FrontMatter = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([A-Za-z_-]+):\s*(.*?)\s*$/);
    if (kv) front[kv[1]] = kv[2].replace(/^["']|["']$/g, '');
  }
  return { front, body: raw.slice(m[0].length) };
}

/** A file is a published page only when its front matter declares `type:` or `audience:`. */
export function isPage(raw: string): boolean {
  const { front } = splitFrontMatter(raw);
  return !!front && ('type' in front || 'audience' in front);
}

/** For site sync scripts: may this file be copied to a public site? */
export function publishable(path: string): { ok: boolean; reason: string } {
  const raw = readFileSync(path, 'utf8');
  const { front } = splitFrontMatter(raw);
  if (!front) return { ok: false, reason: 'no front matter: a file without type and audience is a log, plan or note and is never published' };
  if (!front.type || !(PAGE_TYPES as readonly string[]).includes(front.type)) return { ok: false, reason: `type must be one of ${PAGE_TYPES.join(', ')}` };
  if (!front.audience || !(AUDIENCES as readonly string[]).includes(front.audience)) return { ok: false, reason: 'audience must be user or developer' };
  return { ok: true, reason: '' };
}

const dropAllowed = (s: string) => s.split('\n').filter((l) => !l.trimEnd().endsWith(ALLOW_MARKER)).join('\n');

// ---------------------------------------------------------------- README blocks

type Block = { id: string; pattern: RegExp };

/** Reads docs/README-BLOCKS.md: each "### <id>" heading is followed by a fenced block with the canonical text.
 *  `{Name}` matches any product name; `{Licence}` any licence name; `{Sponsor}` any GitHub sponsors address. */
export function loadBlocks(coreRoot: string): Block[] {
  const file = join(coreRoot, 'docs', 'README-BLOCKS.md');
  if (!existsSync(file)) return [];
  const text = readFileSync(file, 'utf8');
  const out: Block[] = [];
  for (const chunk of text.split(/^### /m).slice(1)) {
    const m = chunk.match(/^([a-z-]+)\n[\s\S]*?```[a-z]*\n([\s\S]*?)\n```/);
    if (!m) continue;
    const canon = m[2].trim().split(/\s+/).map((tok) => tok
      .replace(/[.*+?^$()|[\]\\]/g, '\\$&')
      .replace(/\{Name\}/g, '[^<>\\n]+?')
      .replace(/\{Licence\}/g, '[A-Za-z0-9.+-]+')
      .replace(/\{Sponsor\}/g, '[A-Za-z0-9-]+')).join('\\s+');
    out.push({ id: m[1], pattern: new RegExp(canon) });
  }
  return out;
}

function checkReadmeBlocks(body: string, blocks: Block[]): boolean {
  if (!blocks.length) return true;
  let at = -1;
  for (const b of blocks) {
    const m = b.pattern.exec(body.slice(at + 1));
    if (!m) return false;
    at = at + 1 + m.index + m[0].length - 1;
  }
  // the licence line is last: nothing but whitespace after the final block
  return body.slice(at + 1).trim() === '';
}

// ---------------------------------------------------------------- checks

export type Ctx = { root: string; blocks: Block[] };

export function checkPage(page: Page, ctx: Ctx): string[] {
  const out: string[] = [];
  const isReadme = page.kind === 'readme';
  const body = dropAllowed(page.body);
  const text = stripCode(body);
  const type = page.front.type;
  const audience = isReadme ? 'readme' : page.front.audience;
  const lines = text.split('\n');

  if (!isReadme) {
    if (!type || !(PAGE_TYPES as readonly string[]).includes(type)) out.push('type');
    if (audience !== 'user' && audience !== 'developer') out.push('audience');
  }

  if (audience === 'user') {
    // A user page is plain: no setting keys or internal ticket IDs in the text. Commands and paths in code font are
    // allowed (the reader types or opens them), and so is "API" where another program's screen says it.
    const bare = proseOnly(body.replace(/```[\s\S]*?```/g, ''));
    if ([...bare.matchAll(/\bstack\.[a-z_]+\.[a-z_.]+/g)].some((m) => !/\.(log|json|md)$/.test(m[0])) || /\b[A-Z]{2,}(-[A-Z0-9]+)*-\d+\b/.test(bare)) out.push('user-jargon');
    if (USER_AVOID.test(proseOnly(stripCode(body)))) out.push('user-wording');
    if (/!/.test(bare.replace(/!\[/g, ''))) out.push('user-exclaim');
  }

  if (lines.filter((l) => /^# /.test(l)).length > 1) out.push('one-h1');

  if (!isReadme) {
    // Summary: the first paragraph after the title, before any heading, list or table.
    if (!page.front.generated) {
      const afterTitle = text.replace(/^\s*<!--[\s\S]*?-->\s*/, '').replace(/^\s*# .+\n+/, '');
      const first = afterTitle.split(/\n\s*\n/).map((p) => p.trim()).find((p) => p && !/^<!--/.test(p)) ?? '';
      if (!first || /^(#|[-*>|]|\d+\.)/.test(first)) out.push('summary-missing');
      else if (words(first) > SUMMARY_WORDS) out.push('summary-long');
    }
    // Length: reference and generated pages are exempt.
    if (type !== 'reference' && !page.front.generated) {
      if (audience === 'user' && words(text) > USER_LIMIT) out.push('user-length');
      if (audience !== 'user' && words(text) > DEV_LIMIT) out.push('length');
    }
    // Headings: no skipped levels
    let prev = 1;
    for (const l of lines) {
      const m = l.match(/^(#{1,6}) /);
      if (!m) continue;
      const level = m[1].length;
      if (level > prev + 1) { out.push('heading-skip'); break; }
      prev = level;
    }
  }

  // Links: descriptive text, no bare URL as text, one text one target
  const seen = new Map<string, string>();
  for (const m of text.matchAll(/(?<!!)\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g)) {
    const label = m[1].trim();
    const target = m[2];
    if (BANNED_LINK_TEXT.test(label) || /^https?:\/\//i.test(label)) { out.push('link-text'); break; }
    const key = label.toLowerCase();
    const dest = target.split('#')[0];
    if (target.startsWith('#')) continue; // an anchor on this page
    if (seen.has(key) && seen.get(key) !== dest) { out.push('link-duplicate'); break; }
    seen.set(key, dest);
  }
  // Dead relative links (and images)
  const fileDir = dirname(resolve(ctx.root, page.path));
  for (const m of text.matchAll(/\]\(([^)\s#?]+)(?:[#?][^)\s]*)?[^)]*\)/g)) {
    const t = m[1];
    if (/^([a-z][a-z0-9+.-]*:|\/|<)/i.test(t)) continue;
    if (!existsSync(resolve(fileDir, decodeURI(t)))) { out.push('link-dead'); break; }
  }

  // Voice
  if (text.includes('—')) out.push('em-dash');
  if (EMOJI.test(text)) out.push('emoji');
  if (BANNED_WORDS.test(proseOnly(text))) out.push('filler-word');

  if (isReadme) out.push(...checkReadme(body, ctx));
  return [...new Set(out)];
}

/** A logo, badge or icon is not a picture of the product (docs/STYLE.md, readme-image). */
const NOT_A_PICTURE = /logo|brand|badge|shields\.io|badgen|avatar|favicon|icon/i;

/** True when the text carries a real picture of the product: a markdown or HTML image with non-empty alt text
 *  whose path and alt text do not look like a logo, brand mark, badge, avatar, favicon or icon. A screenshot,
 *  a device photo, a GIF or a diagram passes. */
export function hasImage(text: string): boolean {
  const t = text.replace(/```[\s\S]*?```/g, '');
  for (const m of t.matchAll(/!\[([^\]]*)\](\([^)]*\)|\[[^\]]*\])/g)) {
    if (m[1].trim() && !NOT_A_PICTURE.test(m[1]) && !NOT_A_PICTURE.test(m[2])) return true;
  }
  // HTML and JSX: <img>, <Image> and <picture> children. Alt may be alt="x" or alt={expr}.
  for (const m of t.matchAll(/<(?:img|Image)\b[^>]*?\/?>/gi)) {
    const alt = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/i.exec(m[0]);
    if (!(alt?.[1] ?? alt?.[2] ?? alt?.[3] ?? '').trim()) continue;
    if (!NOT_A_PICTURE.test(m[0])) return true;
  }
  return false;
}

/** Where the gate looks for a product site's landing source (one definition; docs/dev/docs-gate-adoption.md). */
export const SITE_HOME_FILES = [
  'docs/site/src/app/page.tsx', 'docs/site/src/app/page.jsx', 'docs/site/src/app/page.mdx',
  'docs/site/src/pages/index.tsx', 'docs/site/src/pages/index.astro', 'docs/site/index.html',
];

function checkReadme(body: string, ctx: Ctx): string[] {
  const out: string[] = [];
  if (!hasImage(body)) out.push('readme-image');
  const lineCount = body.replace(/\s+$/, '').split('\n').length;
  if (lineCount > README_LINES) out.push('readme-length');

  const noPicture = body.replace(/<picture>[\s\S]*?<\/picture>/g, ' PICTURE ');
  const pictures = (body.match(/<picture>/g) ?? []).length;
  const imgs = (noPicture.match(/<img\b|!\[[^\]]*\]\(/g) ?? []).length;
  const badges = (body.match(/!\[[^\]]*\]\([^)]*(shields\.io|badgen|badge)[^)]*\)|<img[^>]*(shields\.io|badgen|badge)[^>]*>/gi) ?? []).length;
  if (pictures + imgs - badges > 2) out.push('readme-images');
  if (badges > 4) out.push('readme-badges');
  if (/star-history|starhistory|stargazers|api\.star-history/i.test(body)) out.push('readme-stars');

  // Skeleton item 2: one row of links under the identity line: Documentation, Releases and Sponsor at least.
  const head = body.split(/^## /m)[0];
  const row = head.split('\n').find((l) => /\[Documentation\]/i.test(l));
  if (!row || !/\[Releases\]/i.test(row) || !/\[Sponsor\]/i.test(row)) out.push('readme-links');

  if (!checkReadmeBlocks(body, ctx.blocks)) out.push('readme-blocks');
  return out;
}

/** Site sources must not carry a stargazer lookup or a star button (docs/STYLE.md, site chrome). */
export function findSiteStars(root: string, files: string[]): string[] {
  const hits: string[] = [];
  for (const f of files) {
    if (SITE_SKIP.test(f) || !SITE_DIR.test(f)) continue;
    if (/(^|\/)stars?\.[a-z]+$/i.test(f)) { hits.push(f); continue; }
    if (!SITE_EXT.test(f)) continue;
    try { if (SITE_STARS.test(readFileSync(resolve(root, f), 'utf8'))) hits.push(f); } catch { /* unreadable: skip */ }
  }
  return hits;
}

// ---------------------------------------------------------------- discovery and run

export function listFiles(root: string): string[] {
  const g = spawnSync('git', ['-C', root, 'ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' });
  if (g.status === 0) return g.stdout.split('\n').filter(Boolean).filter((f) => existsSync(resolve(root, f)));
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === '.git') continue;
      const p = join(dir, name);
      statSync(p).isDirectory() ? walk(p) : out.push(relative(root, p));
    }
  };
  walk(root);
  return out;
}

export function collect(root: string): Page[] {
  const pages: Page[] = [];
  for (const f of listFiles(root)) {
    const isDoc = /^docs\/.*\.mdx?$/.test(f);
    const isReadme = f === 'README.md';
    if (!isDoc && !isReadme) continue;
    const raw = readFileSync(resolve(root, f), 'utf8');
    const { front, body } = splitFrontMatter(raw);
    if (isReadme) { pages.push({ path: f, kind: 'readme', front: front ?? {}, body }); continue; }
    if (!front || !('type' in front || 'audience' in front)) continue; // a log, plan or note: not a page
    pages.push({ path: f, kind: 'page', front, body });
  }
  return pages;
}

export function evaluate(root: string, coreRoot: string, siteHtml: string[] = []): Record<string, string[]> {
  const ctx: Ctx = { root, blocks: loadBlocks(coreRoot) };
  const all: Record<string, string[]> = {};
  for (const page of collect(root)) {
    const found = checkPage(page, ctx);
    if (found.length) all[page.path] = found;
  }
  // The docs home page (docs/index.md, the file the docs site treats as its landing page) needs a picture too,
  // whether or not it has front matter.
  for (const f of listFiles(root)) {
    if (!/^docs\/index\.mdx?$/.test(f)) continue;
    if (hasImage(splitFrontMatter(readFileSync(resolve(root, f), 'utf8')).body)) continue;
    all[f] = [...new Set([...(all[f] ?? []), 'readme-image'])];
  }
  // The site landing source, when the repo has one, and any built home page the caller names (out/index.html).
  const files = new Set(listFiles(root));
  const home = [...SITE_HOME_FILES.filter((f) => files.has(f)).slice(0, 1), ...siteHtml];
  for (const f of home) {
    let text = '';
    try { text = readFileSync(resolve(root, f), 'utf8'); } catch { continue; }
    if (!hasImage(text)) all[f] = [...new Set([...(all[f] ?? []), 'site-home-image'])];
  }
  for (const f of findSiteStars(root, listFiles(root))) all[f] = [...(all[f] ?? []), 'site-stars'];
  return all;
}

function main(argv: string[]): number {
  if (argv[0] === '--publishable') {
    let bad = 0;
    for (const f of argv.slice(1)) {
      const r = publishable(f);
      if (!r.ok) { console.error(`docs gate: ${f} may not be published: ${r.reason}`); bad++; }
    }
    return bad ? 1 : 0;
  }
  const htmlAt = argv.indexOf('--site-html');
  const siteHtml = htmlAt >= 0 ? argv.slice(htmlAt + 1).filter((a) => !a.startsWith('--')) : [];
  const positional = argv.filter((a) => !a.startsWith('--') && !siteHtml.includes(a));
  const root = resolve(positional[0] ?? '.');
  const coreRoot = resolve(dirname(new URL(import.meta.url).pathname), '..', '..');
  const baselineFile = resolve(root, BASELINE_PATH);
  const found = evaluate(root, coreRoot, siteHtml);

  if (argv.includes('--write-baseline')) {
    if (existsSync(baselineFile)) { console.error(`docs gate: ${BASELINE_PATH} already exists. A baseline is written once, when the gate is adopted. Fix the pages, or use --shrink to drop entries that no longer apply.`); return 1; }
    writeFileSync(baselineFile, JSON.stringify(found, null, 2) + '\n');
    console.log(`docs gate: wrote ${Object.keys(found).length} baseline entries to ${BASELINE_PATH}`);
    return 0;
  }

  const baseline: Record<string, string[]> = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, 'utf8')) : {};
  const stale: string[] = [];
  for (const [path, rules] of Object.entries(baseline)) {
    const now = new Set(found[path] ?? []);
    const gone = rules.filter((r) => !now.has(r));
    if (gone.length) stale.push(`  ${path}: ${gone.join(', ')}`);
  }
  if (argv.includes('--shrink')) {
    const next: Record<string, string[]> = {};
    for (const [path, rules] of Object.entries(baseline)) {
      const kept = rules.filter((r) => (found[path] ?? []).includes(r));
      if (kept.length) next[path] = kept;
    }
    writeFileSync(baselineFile, JSON.stringify(next, null, 2) + '\n');
    console.log(`docs gate: baseline now has ${Object.keys(next).length} entries.`);
    return 0;
  }

  const failures: string[] = [];
  let debt = 0;
  for (const [path, rules] of Object.entries(found)) {
    const allowed = new Set(baseline[path] ?? []);
    const fresh = rules.filter((r) => !allowed.has(r));
    debt += rules.length - fresh.length;
    if (fresh.length) failures.push(`  ${path}: ${fresh.join(', ')}`);
  }
  if (debt) console.log(`docs gate: ${debt} known violation(s) listed in ${BASELINE_PATH}; fix a page and remove its entry.`);
  let status = 0;
  if (failures.length) { console.error('docs gate failed. Fix these pages (rules: doc-standard skill, section 7; docs/STYLE.md):\n' + failures.join('\n')); status = 1; }
  if (stale.length) { console.error(`docs gate: ${BASELINE_PATH} lists violations that no longer exist. Remove them (bun docs-gate.ts <repo> --shrink):\n` + stale.join('\n')); status = 1; }
  if (!status) console.log(`docs gate: ${collect(root).length} page(s) checked.`);
  return status;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
