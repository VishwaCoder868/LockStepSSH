# Architecture: a modular monolith

**Monolith:** one app, one build, one install. No separate services.
**Modular:** the code is split by feature. Each module has a clear border, and other code
can use only what the module offers in its `index.ts`.

## The big picture

```text
renderer (UI)  ──►  preload (list of allowed actions)  ──►  main (backend)  ──►  SSH server
                          all three share only src/contracts
```

```text
src/
  contracts/            messages and types between UI and backend, one file per module
  preload/              what the UI is allowed to do
  main/
    index.ts            starts the app
    app/                puts the modules together
      sessions.ts         all open tabs. One session = connection + terminal + files + user tracking
      fileAccess.ts       lets the files follow the terminal's user (su, sudo, exit)
      security.ts         safety rules for all windows
    core/               small tools for every module (IPC checks, validation, window, errors)
    modules/
      servers/          saved servers, folders and trusted host keys (SQLite)
      connection/       reach a server, check its identity, log in
      secrets/          the separate password window
      terminal/         the shell on the server
      files/            browse, read, save, delete
      userTracking/     which user is the terminal running as?
      privilege/        a hidden shell on the server as another user (su, sudo)
      window/           minimize, maximize and close
  renderer/src/
    app/                     puts the modules together
      App.tsx, useTabs.ts      the window: sidebar, dashboard and tabs
      ServerTab.tsx            one tab: connecting page or Workspace
      Workspace.tsx            one connected server: files, editor and terminal
    modules/                 the same module names as the backend, but the UI part
    components/gnome/        title bar, lists, icons, messages in the GNOME style
    components/ui/           shadcn/ui components with GNOME sizes and colours
    lib/                     small helpers, for example confirm()
    styles/theme.css         all colours of the app
```

## The rules

1. Use another module only through its `index.ts`. Never import a file from inside it.
2. Backend modules use only the modules on their list. Today two links exist:
   `connection` and `privilege` use `secrets`.
3. Modules never use `app/`. The app layer uses the modules, not the other way round.
4. `core/` never uses a module.
5. UI modules never use each other. The files in the UI's `app/` connect them.
6. UI, preload and backend share only `contracts/`.
7. `components/` and `lib/` never use a UI module, and never talk to the backend.
8. A module has the same name everywhere: contract, backend, UI and `window.lockstep.<name>`.
   It uses only its own contract. The exceptions are on a list in the test.
9. Only the UI part of a module calls `window.lockstep.<name>`, and only its `ipc.ts` answers.
10. No circles: a file never uses itself through other files.

`src/architecture.test.ts` checks these rules. `npm test` fails if one is broken.

## One tab, one session

Every tab has a random session ID. Each message about a server carries this ID, and the backend uses
only that session. So an action in one tab can never reach the server of another tab.

- UI: `useSession()` gives the ID of the tab around a component.
- Backend: read it with `inSession(...)` from `core/validation.ts`.
- Never keep a "current server" in the backend.

## How the files follow the user

1. `userTracking` sees that the terminal now runs as another user. This is only a trigger.
2. `app/fileAccess.ts` asks `privilege` for a hidden shell as that user. If a password is needed, the
   separate password window asks for it.
3. `privilege` checks with `id -un` that the server really gave us that user.
4. `FileAccess` replaces `SftpBackend` with `ShellBackend`. Both have the same functions, so the rest of
   the app does not notice.
5. After `exit`, a lost shell or any problem, the files go back to the login user.

The hidden shell can run any command, so only the backend may hold it. The UI has only the actions in
`contracts/files.ts` and "try again" in `contracts/privilege.ts`.

## Inside a backend module

| File        | Job                                                                    |
| ----------- | ---------------------------------------------------------------------- |
| `index.ts`  | The public door. Exports only what others need.                        |
| `ipc.ts`    | Answers the UI's messages for this module and checks every value first |
| other files | The real work. Private to the module.                                  |

## How to add a module

1. Add `src/contracts/<name>.ts` with its messages and types, and add it to `contracts/index.ts`.
2. Add its actions to `src/preload/index.ts`.
3. Create `src/main/modules/<name>/` with `index.ts` and `ipc.ts`.
4. Add it to the list in `src/architecture.test.ts`.
5. Connect it in `src/main/index.ts`, or in `app/sessions.ts` if it belongs to one connection.
6. Create `src/renderer/src/modules/<name>/` if it has a screen.

## Planned modules

Create a module only when its step starts. Empty folders help nobody.

| Module      | Job                                                  | When                |
| ----------- | ---------------------------------------------------- | ------------------- |
| `vault`     | Encrypted passwords (safeStorage or master password) | After the prototype |
| `userAdmin` | Manage Linux users and groups                        | After the prototype |

## Check everything

```bash
npm run check
```

This runs the type check, lint and all tests.
