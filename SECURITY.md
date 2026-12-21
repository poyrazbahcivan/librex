# Security

Report issues privately to the repository owner. Include the affected route and a minimal example with synthetic data. Keep passwords, API keys, session cookies, reading history and exports out of public issues.

## Boundaries

- Run a single Node 22 process on loopback behind a trusted TLS proxy. Replace forwarded host and client IP headers at the edge. Request limits are per process and reset on restart.
- Passwords use salted scrypt. Sessions use random tokens in HTTP-only, SameSite=Lax cookies with Secure in production. The database stores hashes of session and API tokens. Changing a password revokes other sessions. Revoke compromised API keys separately.
- Server Actions enforce origin checks. Cookie-authenticated POST handlers check origin or same-origin fetch metadata. REST writes require a bearer key. Keys grant access to the owner's library and export. Never put them in URLs.
- SQL binds user values. React escapes text and widgets escape SVG content. CSP limits script sources to the site and permits inline framework scripts and the local WASM barcode decoder. Inline script permission is a residual risk.
- Private profiles hide profiles, reviews and passages. Individual hidden books also leave public reading views, counts, widgets and year summaries. Discussion, club participation, votes, explicit passage sharing, lists and swaps have independent audiences. Unlisted clubs are accessible by link.
- Demo accounts expire in 24 hours. New demos and a daily maintenance timer purge expired records. The server may send book searches, bibliographic fields and ISBNs to Open Library. Inference runs locally.
- Keep data, models, application logs, browser traces, backups and environment files outside Git and public web roots. Protect backups like the database. Removal from the running database does not erase backups.
- The service worker caches only same-origin GET pages and static files, never the API, auth, export, demo or image routes. Sign-out sends Clear-Site-Data to remove cached pages and the worker from that browser.
- The e-ink display stores its API key and Wi-Fi password in a git-ignored `config.h` on the device. It verifies the server against a pinned root certificate and has no insecure TLS mode. Give each device its own key and revoke it if the board is lost: anyone with the flash contents holds that key.

## Before release

Run the checks in the README and review dependency advisories. Verify trusted proxy configuration, HTTPS, loopback binding, restore procedures and scheduled cleanup. Automated audits cannot certify accessibility or security. A public multi-user launch also needs a moderation process and abuse monitoring.
