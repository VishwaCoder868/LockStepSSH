# Lockstep SSH

Your files follow your shell. A desktop app for managing Linux servers over SSH.

Status: early prototype. Do not use it with real servers yet.

```bash
npm install
npm run dev
```

## Ubuntu 24.04 and newer: one-time setup

Ubuntu blocks the Chromium sandbox for unknown programs, so `npm run dev` stops with a
"SUID sandbox helper" error. Allow it for this project's Electron (never use `--no-sandbox`):

```bash
sudo install -m 644 dev/apparmor-lockstep-ssh-dev /etc/apparmor.d/lockstep-ssh-dev && sudo apparmor_parser -r /etc/apparmor.d/lockstep-ssh-dev
```

## For developers

The app is a modular monolith. Read [ARCHITECTURE.md](ARCHITECTURE.md) first.
Run `npm run check` before every commit.
