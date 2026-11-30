import { readFileSync } from 'node:fs'
import { Pool } from 'pg'

// Supabase accepts only SSL connections, signed by Supabase's own CA, which Node does not
// trust by default. With DATABASE_SSL_CA pointing to that certificate (Project Settings →
// Database → SSL Configuration → Download certificate) the chain is verified. Without it the
// connection is still encrypted but the server is not authenticated, which is fine only for
// local development. Keep "sslmode" out of DATABASE_URL, because a value there replaces this.
// https://node-postgres.com/features/ssl
export function createPool(databaseUrl: string, caCertificatePath?: string): Pool {
  const ssl = caCertificatePath
    ? { ca: readFileSync(caCertificatePath, 'utf8'), rejectUnauthorized: true }
    : { rejectUnauthorized: false } // safe-anything:ignore (development only, see above)
  const pool = new Pool({ connectionString: databaseUrl, ssl })
  // An idle client that loses its connection (pooler timeout, restart) emits 'error' on the
  // pool; without a listener Node would crash. The pool drops that client and opens a new one.
  // https://node-postgres.com/apis/pool#error
  pool.on('error', (error) => {
    console.error('Lost an idle database connection', error)
  })
  return pool
}

type Retry = { attempts: number; wait: (milliseconds: number) => Promise<void> }

const STARTUP_RETRY: Retry = {
  attempts: 6,
  wait: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
}

// Network errors a pooler or a waking Supabase project gives for a few seconds; a wrong
// password or database name (Postgres codes like 28P01, 3D000) will not fix itself.
const PASSING_FAILURES = new Set(['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE', 'ENOTFOUND', 'EAI_AGAIN'])

// Tries again with a growing pause (1, 2, 4, 8, 16 s) before the server gives up on starting.
export async function checkConnection(pool: Pick<Pool, 'query'>, retry: Retry = STARTUP_RETRY): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await pool.query('select 1')
      return
    } catch (error) {
      if (attempt >= retry.attempts || !isPassingFailure(error)) throw error
      const pause = 1000 * 2 ** (attempt - 1)
      console.error(`La base de datos no respondió (${codeOf(error)}); reintento ${attempt + 1} de ${retry.attempts} en ${pause / 1000} s`)
      await retry.wait(pause)
    }
  }
}

function isPassingFailure(error: unknown): boolean {
  return PASSING_FAILURES.has(codeOf(error)) || /timeout|terminated unexpectedly/i.test(String(error))
}

function codeOf(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : 'sin código'
}
