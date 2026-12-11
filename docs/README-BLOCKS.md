---
title: "README closing blocks"
type: reference
audience: developer
---

# README closing blocks

The five blocks that close every `getmaipai` README, in this order. Copy them; do not rewrite them. The docs gate (`standards/bin/docs-gate.ts`) reads this file: it checks each block is present, in order, and matches. `{Name}` stands for the product name, `{Licence}` for the licence name and `{Sponsor}` for the GitHub sponsors account.

Sponsor account: use `JesseWebDotCom` (the personal page) until the org Sponsors profile is approved, then switch every repo to the org account.

The picture is not a closing block but is checked with them: the README needs at least one real picture of the product (screenshot, device photo, GIF or diagram) with non-empty alt text (`readme-image`). A logo, brand mark, badge, avatar, favicon or icon does not count. The same rule applies to `docs/index.md`, the docs home page, when a repo has one.

The Try it block is conditional and sits high in the README, not among the closing blocks: use it only when the product has a demo. Text: `## Try it`, then one or two sentences saying what the demo lets you do, then a link to the user how-to page that starts it. The link row then reads Documentation · Try it · Install · Releases · Sponsor. Without a browser demo, add one plain status line saying so. The gate does not check it.

The skeleton above them is in [STYLE.md](STYLE.md). The licence rule is in [LICENSING.md](LICENSING.md) and the disclaimer's source is [TRADEMARKS.md](TRADEMARKS.md).

## The blocks

### documentation

Links to the user docs, the developer docs and the API reference, plus where to report a problem. The heading is fixed; the links are the repo's own.

```markdown
## Documentation
```

### how-it-was-built

```markdown
## How it was built

{Name} was built with the help of AI. All code is tested and scanned before release.
```

### sponsor

Org repos use the `getmaipai` account.

```markdown
## Sponsor

MaiPai is free and open source. Sponsorships pay for the hardware and time it takes to build and test it. [Sponsor on GitHub](https://github.com/sponsors/{Sponsor}).
```

### legal-notice

```markdown
<details>
<summary>Legal notice</summary>

MaiPai is open-source software for personal, self-hosted, non-commercial use by you and your household. It is not affiliated with, endorsed by, or sponsored by any platform it can connect to. All product names and trademarks belong to their respective owners. You are responsible for complying with the terms and laws that apply to you and the services you access.

</details>
```

### licence

The last line of the file. Use the repo's own licence name where it is not AGPL-3.0.

```markdown
Code and documentation are licensed under [{Licence}](LICENSE).
```
