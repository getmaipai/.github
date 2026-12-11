---
title: "Settings: one definition, one renderer, three disclosure levels"
type: reference
audience: developer
---

# Settings: one definition, one renderer, three disclosure levels

Full source: platform plan section 6.6 and the settings registry
(`spec/settings/keys.json`, section 3.2).

## Rule 1: a setting lives with the thing it configures, once

Every package declares its settings; the shell renders them inside that
package (a gear in the app header opens that app's own settings page, a
separate page per app; household settings live in Home settings, not in
the app's gear; owner-approved 2026-10-06). News sources live in the News app, a
companion's voice on the companion, an integration's options on its card. Strictly declarative: no
custom settings pages. The one escape hatch is a declared `setup` flow.
Every package's settings are also reachable from the central package list
(Home settings → Store, Account → Apps) as the same renderer pointed at that
package.

MaiPai Stack's settings are the same `SettingsKey` declaration, restricted to keys under `stack.*` (scope device, lives in the Stack, the three levels, the four selectors) with three fields of its own: `needs_restart`, `in_effect` and `pending`. Home's generic renderer draws the Engines page's settings from that declaration exactly as it draws every other section; a secret key (`stack.engines.tts.hf_token`) is stored encrypted by the Stack and read back redacted; a change to a `needs_restart` key is stored as pending and applied when the engine restarts. No second form, no second schema.

## Rule 2: central pages hold only what is central

- **Account**: identity, appearance, my voice and volume, notifications, my
  connections, my AI, privacy and data, signed-in devices.
- **Home settings** (owner and admin only): People and permissions, Devices (Pods, Robots), Store,
  Integrations and credentials, AI, Storage and backups, Network and
  access, Repairs, Health, System.

## Rule 3: AI settings get one home, by role

One card per role (`chat`, `router`, `embed`, `vision`, `image`, `video`,
`coding`, `tts`, `stt`, `wakeword`), with the chosen model, its eval score,
where it runs, and "change." Advanced and expert details fold.

## Rule 4: three levels, disclosed locally, never a global mode

Basic is always visible. Advanced keys fold into one collapsed group at
the end of their section, opened in place, only when there are three or
more (fewer show inline), with the hidden titles as subtext. Expert lives
under Developer tools, admin only. A "modified" filter shows every changed
key. No per-person "advanced mode" switch.

## Rule 5: one index and search, built first

A generated settings index (key, label, help, level, where it lives)
drives the palette and a "Find a setting" box with `@modified`, `@app:`,
`@level:`, and `@person` filters. The docs' settings reference is
generated from the same index, never hand-written.

## Rule 6: modern and calm

Live apply, defaults and reset, help text from the declaration, destructive
confirms, only the kit's form primitives, at most about fifteen keys per
screen, a master toggle at the top of a section, search results with
breadcrumbs.

## Rule 7: every settings screen is the one kit settings shell

An app's settings, Account and Home settings are settings areas declared
as data (spec `areas.json`, or a package's `contributes.settings_area`)
and drawn by the kit's `SettingsShell`. A product writes no settings
layout of its own, and each registry group is placed in exactly one card
(owner-approved 2026-10-06).

## The registry

`spec/settings/keys.json` declares, per key: scope (household, person,
device), selector type (Home Assistant's selector names: `number`,
`select`, `text`, `boolean`, `duration`, `time`, `entity`, `area`,
`person`, `media`), range, default, label, help, `section` with
`collapsed`, `order`, `level` (basic/advanced/expert), `secret`, `needs`
(capabilities), `lives_in` (the package, companion, integration, or
central page that renders it), and `honoured_by: [home, bot]`. Robot-only
keys are declared by the robot in the same format and sent on `hello`; the
hub stores no copy.

The generic renderer is the one consumer of the registry's selector names, and its mapping from selector to field primitive is a table, not a component: with the shell on shadcndashboard (2026-09-21, SHELL-05) Home's settings page maps `boolean` to the template's Switch, `select` to its Select, `number` and `text` to its Input, a secret to a write-only Input, each as shipped, and the grouping (three levels, the advanced fold, section titles) is the kit's own `groupSettings` logic reused unchanged; a selector the table does not know renders the registry's fallback and never crashes the page. A page that hand-draws a field for one key is the defect Rule 1 exists to prevent, in a different coat.

## Storage

Values by scope with per-field last-writer-wins on the oplog (see the link
and sync design in `commons` `spec/dev.md` once it exists). Definitions come
from the registry above and from package manifests.
