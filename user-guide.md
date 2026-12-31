---
title: "User Guide"
---

# Passkeys User Guide

**Version 0.1.34** | December 2026

Passkeys keeps your passwords in a vault that is encrypted and decrypted in
your browser. The server never sees your vault key.

## Two passwords

- **Login password**: identifies you to the server (at least 8 characters).
- **Vault key**: decrypts your vault. It is never sent. **If you lose it, your
  vault cannot be recovered.**

## Signing in and unlocking

1. Open your Passkeys address, enter username and password.
2. Tick **Trust this device** only on your own device. You stay signed in for
   up to 24 hours (otherwise 2 hours) and the browser keeps an encrypted copy
   of the vault, even after logout.
3. Enter the vault key and click **Unlock My Vault**. If you have no vault
   yet, the key you type becomes its key.

The eye icon shows or hides a password.

### Lock and quick unlock

After 15 minutes without a key press, click or touch, the vault locks.
Unsaved changes are restored when you unlock it. For 60 minutes after unlocking,
you may use **Quick unlock**: type the first or last characters of your vault
key, exactly as many as requested (3 or 4). After 3 wrong answers, quick
unlock is switched off and you need the whole vault key.

Both delays can be changed in the user menu, **Security Delays**. They are
remembered on trusted devices only.

## Finding entries

- **Folder View** shows your groups as folders. **List View** shows all
  entries. Phones held upright start in list view.
- The search box matches **titles and tags**, ignoring case. Tick **Extended
  search** in the user menu to also search usernames, URLs and notes (the
  choice is remembered on trusted devices). In folder view,
  after you click a folder, the search is limited to it.

In a list, each entry offers buttons to copy the username or password and to
view details. Clicking an underlined title opens its website.

In the details, click the masked password to show it for 5 seconds. Copied
values are removed from the clipboard after 10 seconds.

## Editing entries

- **+ Add New Credential** creates an entry. Only the title is mandatory.
- In the details, **Edit Details** or **Permanently Delete**.
- **Group / Folder** is a path such as `work/emails`. Typing a new path
  creates the folders.
- **Tags** are separated by commas. **Notes** accept Markdown.
- The username field suggests e-mail addresses used by at least 3 other
  entries; you may type anything else.
- **Generate password** produces `XXXX-XXXX.XXXX;XXXX=XXXX`, without look-alike
  characters such as `O`, `0`, `I`, `l`, `1`, `i`. The editor shows the
  password in clear.

### Organizing folders

Drag an entry onto a folder to move it (onto **Main Vault** to ungroup it).
Select a folder and click **Rename group** to rename it with its subfolders.
Using an existing name merges the two, after a warning.

## Saving

After a change, click **Securely Save Changes**. Nothing is saved on the
server until then.

Passkeys asks for confirmation before you lose work: on logout, on leaving or
reloading the page, on closing an entry you are editing, and before saving
over a newer version made elsewhere. Some mobile browsers do not show the
warning when the page is closed.

The inactivity lock and an expired session do not lose your work: unlock again
(after signing in, if asked) and your unsaved changes come back, including
what you were typing in an entry. They are kept in memory only, so reloading
or closing the page, or logging out, discards them.

If a banner says a newer version exists, **Sync Now** loads it and discards
your unsaved changes, after confirmation.

## History

**Vault History** lists the saved versions with date and size. For each one
you can:

- **download** it (arrow button): you get the file exactly as stored on the
  server, still encrypted;
- **delete** it.

Versions cannot be restored from the application. A version marked ⚠️ is
**not encrypted**: its downloaded file shows your passwords in clear. Once
you have saved your vault, delete it.

## User menu

Click your name:

- **Change Login Password**
- **Synchronize with Server**
- **Extended search**: see [Finding entries](#finding-entries)
- **Security Delays**
- **Change Vault Password**: enter the current key, then the new one twice. It
  needs a connection to the server. Older versions in the history remain
  encrypted with the previous key.
- **Import Vault**: adds the entries of a JSON file. Importing the same file
  twice may create duplicates. Save afterwards.
- **Export to Keepass**: downloads a CSV file. **It contains all your
  passwords in clear**; delete it after use.
- **Help & Documentation**, **About Passkeys**, **Logout**

## Working offline

If the connection drops while Passkeys is open, you can go on using your
vault; a banner shows that you are offline.

- Keep the page open: it cannot be loaded or reloaded without network.
- Changes are not sent automatically. Once online, click **Securely Save
  Changes**. Reloading the page before that loses them.

## Messages

Each temporary message has a close button. The offline banner stays while you
are offline.

## Troubleshooting

- **Cannot unlock**: check the vault key (case matters).
- **Too many failed attempts**: after 5 wrong logins, wait 15 minutes.
- **Offline copy on a shared device**: clear the site data in the browser
  settings.

## Installing and running a server

See [README.md](https://github.com/ChristianQueinnec/passkeys#readme).
