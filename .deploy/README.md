# XServer pull deployment pilot (summit2027)

Purpose: publish reviewed static release files without repeated browser login or inbound SSH. The official site root, other LPs, app/member data, authentication and server settings are excluded. No GitHub or XServer passwords are required for the public repository pull. Indexing remains disabled. The installer accepts either the original locked preview or the exact reviewed Summit registration form action (and the Google response redirect domain). No other event form or data destination is authorized. The optional invite.html is the Summit-only invitation entrance, with form-action none and no form. It links back to the LP and its existing application form.

## One-time server installation
Install the trusted copy of `pull-summit2027.sh` outside public_html, e.g. `$HOME/.danjiri-deploy/pull-summit2027.sh` (mode 700). Use the SHA-256 recorded when this specific script was reviewed. XServer server-panel Cron: every 10 minutes, command `/bin/bash "$HOME/.danjiri-deploy/pull-summit2027.sh"`. Confirm the actual account's HOME, public root, required programs, and cron environment. The recurring process fetches static data only, never executes code pulled from the repository; logs contain no credentials.

## Release
Review changes in a work branch, then explicitly promote the reviewed static files and manifest to `release/summit2027`. The branch is not equivalent to main and ordinary developer pushes don't publish. Keep write access limited to trusted maintainers. A release is pulled only from the SHA returned for that branch; each file's hash and path are checked. The installer itself is pinned separately and isn't updated automatically. For any future form connection or additional path, repeat design/security review.

## Guardrails
Exact LP directory only; fail closed if an existing directory is not managed or has local edits; reject unknown types, symlinks, traversal, duplicate files, invalid hashes, oversize releases; stage before publication; lock concurrent runs; back up previous versions in private storage; rollback on detected publication failure. The public-verification action checks remote bytes against the reviewed manifest.

## Tests
`bash .deploy/tests/test-pull.sh` runs locally with a temporary fake server and mocked network. Live deployment is only verified after XServer Cron is installed and all public files match. A server-side backup is retained for every changed release; retention and rollback procedure should be reviewed after pilot. Never expose the installer or backup folder under public_html.
