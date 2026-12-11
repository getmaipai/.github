---
title: "Adopt the docs gate in a repo"
type: how-to
audience: developer
---

# Adopt the docs gate in a repo

Bump `STD_TAG` to `std-v0.4.3` in your `scripts/check.sh`, write the first baseline once, then fix the listed pages over time. The gate runs inside the standards core, so `scripts/check.sh --docs` runs it with no other wiring.

## Change two lines in scripts/check.sh

The core is already called as `bash "$STANDARDS_DIR/standards/bin/check-core.sh" .`. Change only the pin and its error message:

```bash
STD_TAG="std-v0.4.3"
echo "getmaipai/.github is missing at $STANDARDS_REPO or older than std-v0.4.3 (set MAIPAI_STANDARDS_DIR to a checkout that has standards/bin/ensure-tag.sh)"
```

The gate needs `bun` on the PATH. The core fails with an install hint when it is missing.

## Add front matter to the pages you publish

A file under `docs/` is a page only when its front matter has `type:` or `audience:`. A file with neither (a design log, plan, bench note or report) is never gated and a site sync must not publish it. Give each real page both keys:

```yaml
---
title: "Roll back an engine"
type: how-to        # tutorial, how-to, reference, explanation, decision
audience: user      # user or developer
---
```

A page with only one key fails `type` or `audience`. Add `generated: true` to a generated page to skip the summary and length rules.

## Write the first baseline

Run this once, from the repo root, after the front matter is in place:

```bash
STANDARDS_DIR="$(bash ../.github/standards/bin/ensure-tag.sh std-v0.4.3)"
bun "$STANDARDS_DIR/standards/bin/docs-gate.ts" . --write-baseline
```

It writes `docs/.docs-gate-baseline.json`, a map from file path to the rule ids that file still breaks. The command refuses to run when the file exists, so a later run cannot hide a new violation. Commit the file with the pin bump.

## Work the baseline down

- A new violation fails `scripts/check.sh`. A baselined one prints a count.
- When you fix a page, the gate fails until you remove its entry. Run `bun "$STANDARDS_DIR/standards/bin/docs-gate.ts" . --shrink` to drop every entry that no longer applies.
- The README is checked as `README.md` in the same file: length, images, badges, the link row, and the five closing blocks in [README-BLOCKS.md](../README-BLOCKS.md).
- A site source with a star button or a stargazer lookup is listed as `site-stars` with its path.

## Make the site sync refuse a log

A script that copies markdown to a site calls the gate's publish check for each file and stops on a non-zero exit:

```bash
bun "$STANDARDS_DIR/standards/bin/docs-gate.ts" --publishable docs/user/install.md
```

## Give the README and the site home a picture of the product

The gate rule `readme-image` fails a `README.md`, and a `docs/index.md` when the repo has one, that holds no real picture with non-empty alt text. A real picture is a screenshot, a device photo, a GIF or a diagram. An image whose path or alt text contains logo, brand, badge, shields.io, avatar, favicon or icon does not count, nor does an image inside a code block. The rule `site-home-image` does the same for the site landing source: the first existing file among `docs/site/src/app/page.tsx` (or `.jsx`, `.mdx`), `docs/site/src/pages/index.tsx` (or `.astro`) and `docs/site/index.html`. To check a built page, pass it: `bun standards/bin/docs-gate.ts . --site-html out/index.html`. If the picture cannot land yet, list the file in the baseline under the rule id and remove the entry when the picture lands.

## What the gate does not check

The skill rules a machine cannot measure stay with the writer: reading level, active voice and sentence length, sentence-case task headings that start with a verb, "Overview" or "Introduction" headings, 3 to 7 H2 sections, the decision-record template sections and numbered file names, code font used only for what the reader types, the Apple number and date formats, "new" and "latest" without a version, and the Apple structure of a user task (a short opening, steps in present tense, a "See also" end). The README check does not verify the pitch text against `brand/COPY.md`.

See [STYLE.md](../STYLE.md) for the rule ids and the voice.
