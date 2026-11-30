// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkConnection, createPool } from '../src/config/database.js'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('createPool', () => {
  it('logs a dropped idle connection instead of crashing the process', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const pool = createPool('postgresql://user:pass@localhost:1/db') // safe-anything:ignore (fake URL)

    expect(() => pool.emit('error', new Error('terminating connection due to administrator command'))).not.toThrow()
    expect(logged).toHaveBeenCalled()
    await pool.end()
  })
})

describe('checkConnection', () => {
  function poolFailing(times: number, error: Error) {
    let calls = 0
    return {
      calls: () => calls,
      query: async () => {
        calls += 1
        if (calls <= times) throw error
        return { rows: [{ '?column?': 1 }] }
      },
    }
  }
  const noWait = async () => {}

  it('retries a dropped connection while the database wakes up', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const pool = poolFailing(2, Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }))

    await checkConnection(pool as never, { attempts: 5, wait: noWait })

    expect(pool.calls()).toBe(3)
  })

  it('gives up after the last attempt with the last error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const pool = poolFailing(10, Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }))

    await expect(checkConnection(pool as never, { attempts: 3, wait: noWait })).rejects.toThrow('read ECONNRESET')
    expect(pool.calls()).toBe(3)
  })

  it('does not retry a wrong password or database name', async () => {
    const pool = poolFailing(10, Object.assign(new Error('password authentication failed'), { code: '28P01' }))

    await expect(checkConnection(pool as never, { attempts: 5, wait: noWait })).rejects.toThrow('password')
    expect(pool.calls()).toBe(1)
  })
})
