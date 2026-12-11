# Changelog

Tracks `@maipai/standards` releases (`std-vX.Y.Z` tags), the one
versioned, tagged artifact in this repo. Format follows
[Keep a Changelog](https://keepachangelog.com); versions follow semver.
Everything else in `.github` (org docs, the `maipai` plugin, brand
assets) changes with ordinary commits and isn't separately versioned.

## [Unreleased]

Nothing since std-v0.4.3.

## [std-v0.4.3] - 2026-12-10

### Changed
- `readme-image` now needs a real picture of the product: an image whose path or alt text contains logo, brand, badge, shields.io, avatar, favicon or icon no longer counts.

### Added
- Rule `site-home-image`: the site landing source (`docs/site/src/app/page.tsx` and the other paths in `docs/dev/docs-gate-adoption.md`), or a built page passed with `--site-html`, must carry a real picture too.

## [std-v0.4.2] - 2026-12-09

### Added
- Docs gate rule `readme-image`: a `README.md`, and a `docs/index.md` when the repo has one, must carry at least one image with non-empty alt text (a badge does not count). Baseline entries work as for the other rules.

## [std-v0.4.1] - 2026-12-08

### Fixed
- The docs gate's `user-wording`, `user-jargon` and `filler-word` rules scan prose only: link targets, image paths, reference definitions, HTML tags and web addresses are dropped first, so a link to `docs/user/install.md` no longer fails a user page. The visible link text is still checked.

## [std-v0.4.0] - 2026-12-08

### Added
- The docs gate (`standards/bin/docs-gate.ts`), wired into `check-core.sh`: page type and audience front matter, summary first, length caps, heading, link and voice rules, the user-page rules, README limits and closing blocks, and a ban on star buttons in site sources. A file under `docs/` with no front matter is a log and is never gated or published.
- A per-repo baseline, `docs/.docs-gate-baseline.json`, that only shrinks.
- `docs/README-BLOCKS.md`: the canonical closing blocks for every README.

### Changed
- A repo adopts the gate by bumping `STD_TAG` to `std-v0.4.0` in `scripts/check.sh`; see `docs/dev/docs-gate-adoption.md`.

## [std-v0.2.0] - 2026-09-04

### Added
- The five cross-cutting schemas platform plan 2.1 lists: `error-entry`,
  `logging-line`, `trace-span`, `budget`, `privacy-row`, each as JSON
  Schema 2020-12 with generated Zod and Pydantic v2 bindings and a
  fixture round-trip test. Meant to be imported cross-repo by `$ref`;
  `home/spec/` does this for `error-entry` and `privacy-row`.

## [std-v0.1.0] - 2026-09-03

### Added
- `bin/check-core.sh`: the shared `check.sh` core (gitleaks, the PII
  wordlist scan, the prose lint with its `<!-- prose-lint: allow -->`
  escape, the licence check), pinned by `.github`, `home`, `bot`, and
  `catalog`.
- Plugin skills `new-package`, `standards-check`, `verify-screenshots`.
- The platform standards docs this package enforces: `docs/PACKAGES.md`,
  `docs/UI.md`, `docs/SETTINGS.md`, `docs/ENGINEERING.md`,
  `docs/UPDATES.md`, `docs/BACKUPS.md`, `docs/NOTIFICATIONS.md`, and
  extensions to `CLAUDE.md`, `STACK.md`, and `docs/STYLE.md`.
