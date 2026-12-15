---
title: Sync
sidebar:
  order: 4
---

Each desktop daemon, Android install and web server owns a full database and is a **peer** of the others. There is
no hub: every peer syncs with the peers it is linked with and passes on what it took from the others, so peers that
never reach each other still end up alike.

## Cells

X-App's `sync_engine`, which the base app sets up from the tables in `src/shared/task_sync.ts`, tracks every synced value as a **cell**: one column of one row, with the time it was last
written and the device that wrote it. A row's existence is a cell of its own. Every write to a synced table updates
its cells and bumps a sequence number.

When two devices change the same cell, the **newest write wins** on every device. Different cells never conflict, so
edits to different fields of the same task always merge. Batches are applied parents first: groups before their tags,
tasks before their tags, completions and time entries.

## Peers

X-App's `sync_peer`, which the base app sets up, runs in the desktop daemon, on the phone and in the server.
Two devices link with **Link a device**: either one asks (or, already in a group, invites), both show the same code
derived from one-time keys, and the user accepts on both (X-App's `sync_link`). Every call between them is then sealed
with both devices' keys (tweetnacl's box), so it needs no account or token. Each peer keeps a cursor per linked device,
exchanges changes on a timer and after local writes, and holds a waiting call open to hear of the other's changes at
once. The list of linked devices travels with each exchange, so devices are introduced to each other and a removal
reaches every one.

The calls travel over [js-libp2p](https://libp2p.io) (X-App's `peer_node` and `peer_wire`): each daemon is a libp2p node
whose peer ID comes from `sync-peer-key` beside the database, streams are Noise-encrypted, devices find each other by
mDNS, and a reachable daemon relays for one that cannot be reached. The sync port is **23928** (`ports.peer` in
`src/app.ts`); X-App keeps every app's from 10000 to 32767, and `X_TASKS_PEER_PORT` or Settings change it.

| Who answers                   | Where                                                    | Turned on by                                       |
| :---------------------------- | :------------------------------------------------------- | :------------------------------------------------- |
| The desktop daemon            | port 23928: TCP for daemons, WebRTC-Direct (UDP) for phones | **Let other devices connect**, on unless turned off (`sync-listening.json`) |
| The web server (headless daemon) | the same node on the same port                       | always; `sync_port` in its config or the NixOS module's `syncPort` |
| A phone                       | nobody; it dials out over WebRTC-Direct                  |                                                    |

Each device keeps its keys and linked devices in `sync-peers.json` beside the database, or in local storage on a
phone. `POST /api/device/get_sync_status` on the daemon's socket shows the node's addresses, each ending in `/p2p/`
and its peer ID.

A restore runs `forget_history`: the copy starts a new generation and makes each linked device match it once, removing
what the backup did not have. The receiving device backs itself up first.

## What is synced

Tasks, tags, groups, links, completions, time entries, task history and most settings. Window layout, the MCP endpoint and backup
settings stay with each device.

A subtask added on one device under a task deleted on another is removed too, so no orphans survive a merge.
