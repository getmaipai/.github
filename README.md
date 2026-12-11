# getmaipai/.github

The org's shared home for [MaiPai](https://getmaipai.github.io/): the standards every repo follows, the Claude Code plugin, and the org profile.

[Documentation](docs/STYLE.md) · [Releases](https://github.com/getmaipai/.github/releases) · [Sponsor](https://github.com/sponsors/JesseWebDotCom)

![Diagram of the MaiPai repos: Stack and Commons support Home, and Go, Bot and Catalog connect to it](docs/images/org-map.svg)

## What is here

- **[profile/README.md](profile/README.md)**: the org profile shown on
  [github.com/getmaipai](https://github.com/getmaipai).
- **[CLAUDE.md](CLAUDE.md)**: org-wide standards for every repo (git workflow,
  verification, docs, privacy, releases, security). Claude Code sessions load
  this automatically via the directory-level copy on the dev machine.
- **[STACK.md](STACK.md)**: the tech stack standard.
- **[standards/README.md](standards/README.md)**: the shared checks every repo runs, pinned by tag (current: std-v0.4.3).
- **[docs/STYLE.md](docs/STYLE.md)**: the three-tier documentation style guide.
- **[docs/DECISIONS.md](docs/DECISIONS.md)**: the org decision record, the
  why behind each rule change, dated.
- **[SECURITY.md](SECURITY.md)** / **[CONTRIBUTING.md](CONTRIBUTING.md)**:
  org-default community health files (apply to every repo without one).
- **[plugin/](plugin/)**: the `maipai` Claude Code plugin: shared skills,
  hooks (see [plugin/hooks/README.md](plugin/hooks/README.md)) and the
  `design-resolver` agent. Install once:
  `/plugin marketplace add getmaipai/.github` then `/plugin install maipai`.

## Documentation

- [Documentation style guide](docs/STYLE.md) and [how to adopt the docs gate](docs/dev/docs-gate-adoption.md)
- [Verification and testing](docs/VERIFICATION.md)
- Report a problem in [GitHub Issues](https://github.com/getmaipai/.github/issues).

## How it was built

.github was built with the help of AI. All code is tested and scanned before release.

## Sponsor

MaiPai is free and open source. Sponsorships pay for the hardware and time it takes to build and test it. [Sponsor on GitHub](https://github.com/sponsors/JesseWebDotCom).

<details>
<summary>Legal notice</summary>

MaiPai is open-source software for personal, self-hosted, non-commercial use by you and your household. It is not affiliated with, endorsed by, or sponsored by any platform it can connect to. All product names and trademarks belong to their respective owners. You are responsible for complying with the terms and laws that apply to you and the services you access.

</details>

Code and documentation are licensed under [AGPL-3.0](LICENSE).
