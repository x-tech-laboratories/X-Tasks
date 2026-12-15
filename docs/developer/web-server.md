---
title: Web server
sidebar:
  order: 5
---

X-App's `run_server` serves the X-Tasks page to browsers from a database of its own, and is a device the desktop and
Android apps [sync](/developer/sync/) with. Pages that are open update by themselves when anything changes.

## Running it

```sh
npm run build
npm run hash-password -- owner.hash
X_TASKS_CONFIG=server.json X_TASKS_PASSWORD_HASH_FILE=owner.hash npm start
```

| Variable                     | Meaning                                                                                      |
| :--------------------------- | :------------------------------------------------------------------------------------------- |
| `X_TASKS_CONFIG`             | A JSON file naming the `database` and the `backups_folder`, and optionally a `sync_address` and `sync_port`. |
| `X_TASKS_PASSWORD_HASH_FILE` | The owner's password hash, made with `npm run hash-password`.                                |
| `X_TASKS_HOST`, `X_TASKS_PORT` | The address and port the web UI listens on. Default `127.0.0.1` and `3918`.                |
| `X_TASKS_PEER_PORT`          | The port sync listens on, TCP and UDP. Default `23928`.                                      |

Run `npm start -- --help` for every option.

An install has one owner and no other users: browsers sign in with the owner's password alone. `npm run hash-password
-- <name> owner.hash` names the owner as single sign-on or a reverse proxy names them. An accounts file from before
X-App 0.179 with several lines signs in with the first, and the server keeps that account and deletes the others.

The server is one more device that syncs, with the same libp2p node as the desktop daemon on port 23928, TCP and UDP.
Link it from its own web page's Sync section, or from another device's **Link a device**. The accounts live in `accounts.db` beside the database; a server that kept
them in `tasks.db` moves them there on its first start, after a backup, and its tokens keep working.

The server takes its own daily backups. It answers MCP at `POST /api/mcp`, behind the same sign-in as the other calls,
so an assistant on another machine reaches the tasks with one of an account's access tokens, which start `xtk_`. A
read-only token runs only the tools that read.

```sh
claude mcp add --transport http x-tasks https://tasks.example.org/api/mcp --header "Authorization: Bearer <token>"
```

## NixOS

`nix build ./nix` builds the packaged server. The flake (`github:x-tech-laboratories/X-Tasks?dir=nix`) has X-App's
NixOS module, which runs it as a service:

```nix
imports = [ x-tasks.nixosModules.default ];
services.x-tasks = {
  enable = true;
  adminsFile = "/run/secrets/x-tasks-owner";
  openFirewall = true;   # the web UI's port, and the sync port on TCP and UDP
};
```

| Option          | Default      | Meaning                                                              |
| :-------------- | :----------- | :------------------------------------------------------------------- |
| `enable`        | `false`      | Run the server                                                       |
| `package`       | the flake's  | The server package                                                   |
| `host`          | `127.0.0.1`  | The address to listen on                                             |
| `port`          | `3918`       | The port                                                             |
| `adminsFile`    |              | The owner's password hash, kept out of the Nix store                 |
| `syncAddress`   | `null`       | Where devices reach this server's sync, ending in `/api/`            |
| `syncPort`      | `23928`      | The port sync listens on, TCP and UDP, from 10000 to 32767           |
| `openFirewall`  | `false`      | Open the port in the firewall, and `syncPort` on TCP and UDP         |

The older `services.x-tasks-server` names still set these, `passwordHashFile` as `adminsFile`. It keeps its database
and backups in `/var/lib/x-tasks-server`, as before, in the `x-tasks` systemd service. Put a TLS reverse proxy in front
of it: Android only syncs over https.

## HTTP API

Every call the page makes is also an HTTP endpoint. Send the token as an `Authorization: Bearer` header and
`POST /api/call/<call>` with the arguments as a JSON list in order or by name as a JSON object:

```sh
curl -s -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '[]' https://tasks.example.org/api/call/list_tasks
curl -s -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"task_id": "t1", "title": "Water the plants"}' https://tasks.example.org/api/call/set_task_title
```

The calls and their arguments are described in `src/shared/tasks_feature.ts`, and `/api/openapi.json` lists them all,
such as `list_tasks`, `add_task`, `set_task_done`, `tag_task`, `list_tags` and `list_tag_groups`, beside the base app's
`get_settings` and `set_setting`. The older path `POST /api/<call>` is gone.

### Items for other apps

Like every X-app, the server answers four read-only calls that let another program read tasks without knowing the
calls above, each answering with the same item shape (`id`, `kind`, `title`, `snippet`, `link`, `status`,
`changed_at`, `detail`), and the optional fifth, `get_item_texts`, for a task's whole notes. They come from X-App's `items` (`src/shared/task_items.ts`), and a read-only token may make
them, as it may every `list_` and `get_` call.

| Call                                 | Answers                                                                                                   |
| :----------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| `list_item_kinds()`                  | `[{ kind: "task", label: "Task", has_text: true }]`                                                       |
| `search_items(query, limit)`         | Tasks whose title or notes hold every word, done ones too: the title above the notes, open before done   |
| `get_items(ids)`                     | Those tasks as they are now; an id left out is gone                                                       |
| `list_item_changes(since, limit)`    | Tasks changed after `since`, oldest first, from the task history; a deleted one as `id`, `kind`, `is_deleted` |
| `get_item_texts(ids)`                | Each task's whole notes as `id`, `text`, `format` (`markdown`), `changed_at` and `is_truncated`, cut to 256 KB; a task with no notes, or gone, is left out |

A task's `status` is `done` or empty, its `snippet` is its notes as plain text, its `link` is `x-tasks://task/<id>`,
and `detail` holds `due`, `start`, `repeats`, `done_at`, `my_day`, `estimate_minutes`, `parent` and `tags` where the
task has them. Pass the last `changed_at` seen as `since` next time to miss no change.

```sh
curl -s -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '["groceries", 10]' https://tasks.example.org/api/call/search_items
```

| Path              | Purpose                                                         |
| :---------------- | :-------------------------------------------------------------- |
| `api/<call>`      | A bridge call                                                   |
| `api/events`      | A server-sent event stream: `hello` with the client id, then `changed` |
| `api/sync/peer`   | Linked devices' sealed [sync](/developer/sync/#peers) calls over https, open without sign-in; daemons use libp2p |
| `api/sync/<call>` | The server's own sync calls, for the signed-in owner          |
| `login`           | Browser sign-in, with the owner's password                     |

Paths are relative, so the app also works when a proxy serves it under a sub-folder. A page sends its client id in
the `x-client-id` header so the server tells every other page about its changes, but not that one.

## Opening a view from the address

`?view=` opens a view without changing the saved launch view: a built-in view (`my_day`, `upcoming`, `all`, `active`,
`completed`, `reports`) or tags by name (`?view=Work,Home`).
