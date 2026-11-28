import { DatabaseSync } from 'node:sqlite'

import { app, type TasksMethods } from '../src/app.ts'
import * as task_database from '../src/shared/task_database.ts'

// ============================================================================
// A store for tests
// ============================================================================

let database: DatabaseSync | null = null

// Opens the app's store on a connection, as the base app does on every host; an in-memory one unless given.
export function open_test_database(connection: DatabaseSync = new DatabaseSync(':memory:')): DatabaseSync {
  database = connection
  app.open_store(connection)
  return connection
}

export function close_test_database(): void {
  database?.close()
  database = null
}

export function test_database(): DatabaseSync {
  if (!database) throw new Error('no test database is open')
  return database
}

type Rest<Method> = Method extends (database: never, ...args: infer Args) => infer Result ? (...args: Args) => Result : never
type StoreHelpers = { [Name in keyof typeof task_database]: Rest<(typeof task_database)[Name]> }

// Every call as the page makes it on the open test database, each write recorded in the history, and the store's own
// helpers, such as task_settings, given the database.
export const store = new Proxy({} as TasksMethods & StoreHelpers, {
  get: (_target, name: string) => (...args: unknown[]) => {
    const calls = app.bind_methods(test_database, () => undefined) as unknown as Record<string, (...args: unknown[]) => unknown>
    if (name in calls) return calls[name]!(...args)
    return (task_database as unknown as Record<string, (...args: unknown[]) => unknown>)[name]!(test_database(), ...args)
  }
})
