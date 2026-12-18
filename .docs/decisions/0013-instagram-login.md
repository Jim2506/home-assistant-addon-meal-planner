# 0013: Instagram login via session ID, not credentials

- **Status:** accepted
- **Date:** 2026-12-18
- **Extends:** [0004](0004-import-pipeline.md) (cookies option)

## Context

0004 added an `instagram_cookies` option: a path to a Netscape `cookies.txt` under `/share`. In practice that meant exporting a file with a browser extension and copying it onto the HA host. A wrong path was silently ignored, and an expired login looked like any other failed import, so the user could not tell when to renew it. Storing username and password in the configuration instead was considered.

## Decision

- **No username/password option.** Logins from a server trigger Instagram's checkpoints (confirm-it's-you, email/SMS codes, 2FA) that a headless add-on can't answer, and can get the account locked. yt-dlp only supports cookies for Instagram. A password option is also stored in plain text in `/data/options.json` and in every backup.
- **New masked option `instagram_sessionid`** (`password?`): the value of the `sessionid` cookie, copied from the browser's developer tools. At import time `main.instagram_login()` writes it as a one-cookie Netscape file to `/data/instagram_session.txt` (mode 600) and passes that to the importer. yt-dlp treats an account as logged in when `sessionid` is present, so no other cookie is needed. The session ID wins over `instagram_cookies`, which stays for existing setups. Clearing the option deletes the file.
- **Errors name the login problem** (`importer.caption_error()`), only when all fetch methods failed:
  - With a login configured, `session_valid()` requests `instagram.com/accounts/edit/` without following redirects; a redirect to `/accounts/login` or `/` means the session is gone → "Instagram-Login abgelaufen …". Anything else (200, other redirects, errors) leaves the technical message.
  - A configured but missing cookie file or an unusable session ID → that note, followed by the anonymous fetch errors.
  - Without a login, if the errors mention a login wall → "Instagram verlangt einen Login …" with a hint to set the session ID.
- No proactive check at startup or in the UI: anonymous imports often work, so an expired login is only worth mentioning when an import actually fails.

## Consequences

- Renewing the login is copy-paste in the add-on configuration plus a restart; DOCS.md explains where to find the cookie and to use a secondary account.
- The expiry check is one extra request to Instagram, only after a failed import with a login configured. If Instagram changes the redirect behaviour, the check returns "unknown" and the old technical message appears.
- instaloader still ignores the login (see backlog).
