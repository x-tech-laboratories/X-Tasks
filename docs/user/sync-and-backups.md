---
title: Sync and backups
sidebar:
  order: 8
---

## Desktop, web and mobile

X-Tasks is the same app in three places:

- the **desktop app**, with its own database on your computer;
- the **web app**, served to any browser by an X-Tasks server from the server's database;
- the **Android app**, with its own database on your phone.

Every copy works fully offline. **Sync** keeps the copies in step with each other, so every device, and every browser
signed in to a server, shows the same tasks, tags and settings. There is no central copy: each device syncs with the
devices it is linked with, and passes on what it took from the others.

## Sync

### This device and your devices

**Settings › Data › Sync** shows **This device** first, with the name your other devices list it by (**Rename**
changes it), then **Your devices**: each one you have linked, whether it is a computer, a phone or one that is always
on, and when it last synced.

### Linking a device

1. Open X-Tasks on both devices, on the same network.
2. On either one, press **Link a device**. Devices running X-Tasks on the network are listed under **Found on this
   network**; pick the other one, or type its address or device ID.
3. Both devices show the same code, as emoji and as numbers. Check they match and press **They match** on both. If
   they don't, press **They don't match** and start again.

A device that already has linked devices invites the one you picked instead, which shows **Link** and **Ignore**. A
phone announces nothing on the network: once the phone app has connected to a computer, that computer lists it.

The two copies merge: nothing is replaced and nothing is asked. A new device is introduced to every device already
linked, so a phone linked with your laptop also syncs with your server.

From then on, each device syncs by itself. Changes made offline are kept and sent once another device can be reached
again. **Remove** in a device's menu stops it syncing with every device.

### Addresses

Devices find each other on the local network by themselves. For one they cannot find, such as a server reached over a
VPN, **Edit…** in its menu takes a list of addresses tried in order: an IP address, a name with a port, or a libp2p
address. **Also find it automatically** tries the found addresses after the list.

### Letting other devices connect

A computer lets other devices connect from the start. **Let other devices connect** and its **Port** sit under
**Advanced**. X-Tasks syncs on port **23928**, on TCP for computers and on UDP for phones, so a firewall on the
computer must let both in.

### After updating from an older version

- Devices you had already paired stay linked.
- The sync port moved from 3928 to **23928**. Open the new port, TCP and UDP, in a firewall that let 3928 in.
- A server has one owner and no other users: you sign in to its web page with the owner's password alone, with no
  user name. See [Web server](/developer/web-server/).
- Which X-Tasks a window shows, and whether other web pages may reach this computer's, moved to **Daemon settings**
  at the end of Settings. Web pages are served over https only.

### How changes are merged

Every value a task, tag or setting holds — a title, a set of notes, a due date, one tag on one task — is synced **on
its own**, and the **latest edit of each value wins**. So editing a task's title on your phone and its notes on your
laptop keeps both edits. A subtask added on one device under a task deleted on another is deleted too.

Your [history](/user/history/) syncs along with everything else.

Some things stay with each device: window layout, the MCP server setting and backup settings.

### Safety

Devices sync over [libp2p](https://libp2p.io), encrypted end to end, and every message between two devices is also
sealed with both devices' keys, so nobody else can read or change it, not even a device that passes it on. Sync needs
no password: a device is trusted because you linked it and compared the codes.

### Restoring and sync

Restoring a backup, on a device or on the server, makes every linked device match the restored tasks. Each of them
backs itself up first.

## Backups

In **Settings › Data › Backups**:

- **Back up now** saves a copy of every task, tag and setting, named by when it was taken.
- **Back up daily** takes one each day while the app runs; **Daily backups to keep** limits how many stay. Backups made
  by hand are always kept.
- Each backup in the list can be **restored** or **deleted**.

On Android, pick a **Backup folder** in the phone's storage, such as Documents, where file managers and sync apps can
reach the backups. Before taking the server's tasks, the phone also saves its old ones in the app's storage.

The server keeps its own backups too; see [Web server](/developer/web-server/).
