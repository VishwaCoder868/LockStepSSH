import { DatabaseSync } from 'node:sqlite'
import type {
  FolderDetails,
  SavedServer,
  ServerDetails,
  ServerFolder,
  ServerLibrary
} from '@contracts/servers'

const VERSION = 1

// Never add a column for a password here. Secrets do not belong in this file.
const TABLES = `
  CREATE TABLE folders (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    parentId INTEGER REFERENCES folders(id)
  ) STRICT;
  CREATE TABLE servers (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    host TEXT NOT NULL,
    port INTEGER NOT NULL,
    username TEXT NOT NULL,
    keyPath TEXT,
    folderId INTEGER REFERENCES folders(id)
  ) STRICT;
  CREATE TABLE hostKeys (
    address TEXT PRIMARY KEY,
    fingerprint TEXT NOT NULL
  ) STRICT;
`

/** The database file with the saved servers. Use ':memory:' in tests. */
export class ServerStore {
  private readonly db: DatabaseSync

  constructor(path: string) {
    this.db = new DatabaseSync(path)
    const { user_version: version } = this.db.prepare('PRAGMA user_version').get() as {
      user_version: number
    }
    if (version > VERSION) {
      throw new Error('The saved servers belong to a newer version of this app.')
    }
    if (version === 0) this.inOneStep(() => this.db.exec(`${TABLES} PRAGMA user_version = 1;`))
  }

  load(): ServerLibrary {
    const all = (table: string): unknown[] =>
      this.db
        .prepare(`SELECT * FROM ${table} ORDER BY name COLLATE NOCASE, id`)
        .all()
        .map((row) => ({ ...row }))
    return { folders: all('folders') as ServerFolder[], servers: all('servers') as SavedServer[] }
  }

  server(id: number): SavedServer | null {
    const row = this.db.prepare('SELECT * FROM servers WHERE id = ?').get(id)
    return row ? ({ ...row } as unknown as SavedServer) : null
  }

  saveServer(id: number | null, details: ServerDetails): number {
    const { name, host, port, username, keyPath, folderId } = details
    const values = [name, host, port, username, keyPath, folderId]
    if (id === null) {
      const result = this.db
        .prepare(
          'INSERT INTO servers (name, host, port, username, keyPath, folderId) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(...values)
      return Number(result.lastInsertRowid)
    }
    const result = this.db
      .prepare(
        'UPDATE servers SET name = ?, host = ?, port = ?, username = ?, keyPath = ?, folderId = ? WHERE id = ?'
      )
      .run(...values, id)
    if (result.changes === 0) throw new Error('This server does not exist any more.')
    return id
  }

  removeServer(id: number): void {
    this.db.prepare('DELETE FROM servers WHERE id = ?').run(id)
  }

  saveFolder(id: number | null, { name, parentId }: FolderDetails): number {
    if (id === null) {
      const result = this.db
        .prepare('INSERT INTO folders (name, parentId) VALUES (?, ?)')
        .run(name, parentId)
      return Number(result.lastInsertRowid)
    }
    // Only the name: moving a folder could put it inside itself.
    const result = this.db.prepare('UPDATE folders SET name = ? WHERE id = ?').run(name, id)
    if (result.changes === 0) throw new Error('This folder does not exist any more.')
    return id
  }

  /** Everything inside moves one level up, so no server is lost. */
  removeFolder(id: number): void {
    this.inOneStep(() => {
      const parent = '(SELECT parentId FROM folders WHERE id = ?)'
      this.db.prepare(`UPDATE servers SET folderId = ${parent} WHERE folderId = ?`).run(id, id)
      this.db.prepare(`UPDATE folders SET parentId = ${parent} WHERE parentId = ?`).run(id, id)
      this.db.prepare('DELETE FROM folders WHERE id = ?').run(id)
    })
  }

  /** The trusted identity of each address. */
  readonly hostKeys = {
    get: (address: string): string | null => {
      const row = this.db.prepare('SELECT fingerprint FROM hostKeys WHERE address = ?').get(address)
      return row ? String(row.fingerprint) : null
    },
    set: (address: string, fingerprint: string): void => {
      this.db
        .prepare('INSERT OR REPLACE INTO hostKeys (address, fingerprint) VALUES (?, ?)')
        .run(address, fingerprint)
    },
    remove: (address: string): void => {
      this.db.prepare('DELETE FROM hostKeys WHERE address = ?').run(address)
    }
  }

  /** All changes are saved, or none of them. */
  private inOneStep(run: () => void): void {
    this.db.exec('BEGIN')
    try {
      run()
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }
}
