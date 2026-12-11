---
title: "The notification system"
type: reference
audience: developer
---

# The notification system

Full source: platform plan section 2.6.

## Events are declared, not invented

A package or core declares each notification: `id`, `level` (`immediate`,
`time_sensitive`, `passive`), `audience` (a person, the household, admins,
parents of a child, or `operator` for a product that has no people,
such as the Stack), a plain-language template, optional `actions[]`, a
default channel set, and a `privacy` flag (never on a shared screen). The
catalog lint refuses a notification without a level and a template.
Repairs, Updates, backups, credentials, and robot health all use the same
declarations, nothing bespoke.

MaiPai Stack is one producer and, for its own admin, one notifier. It emits one typed event feed (`/stack/v1/events`, replayable by `Last-Event-Id`) and has its own operator notifications: an event catalog, notifiers the admin turns on (the admin page bell, Telegram with the admin's own bot, ntfy, webhook, email), a sent log and an admin inbox, so a Stack running without Home still tells its admin about a model down, a full disk, an update or a browser session that needs a person. It holds no recipient for any other person. Home's bridge (`backend/src/lib/stack/events.ts`) still turns the Stack's events into declared notification types for household admins and is the only system that notifies people; Home keeps every per-person channel, address and quiet hour. (Owner-approved: 2026-12-01 (Jesse in chat).)

## Levels

- **`immediate`**: delivers now, everywhere, through quiet hours. Someone
  at the door, a safety-flagged turn for a parent, a robot fallen or stuck,
  a security action awaiting confirmation.
- **`time_sensitive`**: delivers now but is held during quiet hours. A
  timer, a reminder, a download finished, someone arrived home.
- **`passive`**: batched into a digest up to three times a day at
  household-set times. Updates ready, a Repairs item, the weekly family
  audio summary, new episodes.

Quiet hours are set per household and per person; a child's are set by a
parent. Rate limits apply per event id. Per-channel and per-event switches
live in Profile.

## Channels, all inside the house

The shell's notification center and system notifications from the open
app; browser-maker push only as an opt-in relay. Go local notifications
from the hub's event stream, with a TV overlay and speech through a
companion if present; the robot speaks once at a natural moment
(`immediate` interrupts) and turns
actions into a spoken question; pods and Desktop use the same overlay and
chime; email and SMS only as later integration packages; Telegram is the one
off-LAN channel that exists today (a direct call from the machine to
Telegram's API, opt-in, with a "send a test" in its form), and ntfy
(self-hosted first) joins it on the Stack. Any channel that
would need a third-party relay off the LAN is off by default and listed on
the privacy page, per the org's zero-phone-home rule in
[`CLAUDE.md`](../CLAUDE.md).

## Routing

To the person on every device they are signed into, deduplicated by event
id (read on the phone clears the TV), never to a shared screen when
`privacy` is set. Household events go to every adult; a child's events go
to the child and, when the level says so, their parents. Actions round-trip
once with the idempotency rule.

## Visible after the fact

A thirty-day center per person with the digest expanded, and an admin log
of what fired, to whom, and how.
