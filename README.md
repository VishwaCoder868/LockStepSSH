<p align="center">
  <img src="lockstep-ssh/src/renderer/src/assets/logo.svg" width="120" alt="Lockstep SSH logo">
</p>

<h1 align="center">Lockstep SSH</h1>

<p align="center"><b>Your files follow your shell.</b><br>
An open-source desktop app for managing Linux servers over SSH.</p>

![The terminal runs as root after sudo -i, and the files panel and editor work as root too](docs/screenshot.png)

> [!WARNING]
> This is an early prototype. Do not use it with important servers yet.

## Why?

In most SSH tools, the file panel stays with the user who logged in. When you run `sudo -i` in the
terminal, the files do not follow, so you cannot open or edit root's files there.

In Lockstep SSH they follow. Run `su` or `sudo`, and the file browser and editor switch to that user
too. Type `exit`, and they switch back.

## What works today

- Terminal, file browser and code editor in one window
- Files follow the terminal after `su -`, `su - <user>`, `sudo -i` and `sudo su - <user>`
- Many servers at the same time, each in its own tab
- Saved servers in folders
- Login with a password or an SSH key

## Not ready yet

- Saved passwords
- Upload, download and rename
- Managing Linux users and groups
- One-time codes (2FA) and ssh-agent
- Installers for Windows and Ubuntu

It is tested on Ubuntu desktop, with Ubuntu 24.04 and 26.04 servers. Windows is planned, but not tested yet.

## Privacy and security

- No account, no cloud, no tracking.
- The app connects only to the servers you choose. Its pages have no internet access.
- Passwords are typed in a separate window. They are not saved.
- Your private keys are not copied. The app stores only their path.
- The server's identity is checked, and a changed host key is blocked.

Nobody outside the project has reviewed the security yet.

## Try it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/VishwaCoder868/LockStepSSH.git
cd LockStepSSH/lockstep-ssh
npm install
```

On Ubuntu 24.04 or newer, do the
[one-time setup](lockstep-ssh/README.md#ubuntu-2404-and-newer-one-time-setup) first. Then start the app:

```bash
npm run dev
```

No server to test with? [test-servers](test-servers) has two small ones for Docker. Their passwords are
public, and they can be reached only from your own computer.

```bash
docker compose -f ../test-servers/compose.yaml up -d
```

## For developers

Built with Electron, React, TypeScript, [ssh2](https://github.com/mscdex/ssh2),
[xterm.js](https://xtermjs.org) and [Monaco](https://microsoft.github.io/monaco-editor/).
Read [ARCHITECTURE.md](lockstep-ssh/ARCHITECTURE.md) first, and run `npm run check` before a commit.

## License

[MIT](LICENSE)
