import { EventEmitter } from "node:events"

import { Pool, type PoolConfig } from "pg"

import { attachDatabasePoolGuards, createDBClient, getDBPool } from "@repo/db/client"
import { getEnbBackupDb, resetEnbBackupDbForTests } from "@repo/db/enb-backup/client"

/**
 * Stand-in for pg.Client. The real Pool still owns idle-list removal; this only
 * avoids opening a TCP connection. `pg` calls `new Client(config)` and then
 * `connect` / `query` / `end`.
 */
class FakePgClient extends EventEmitter {
	static latest: FakePgClient | undefined

	_queryable = true
	_ending = false
	connection = { stream: { destroy(): void {} } }

	constructor(_config?: PoolConfig) {
		super()
		FakePgClient.latest = this
	}

	connect(callback: (err?: Error) => void): void {
		callback()
	}

	query(_text: unknown, _values?: unknown, _callback?: (err: Error | undefined) => void): void {
		// Leave the callback pending. pool.query rejects via its client error listener.
	}

	end(callback?: () => void): void {
		this._ending = true
		callback?.()
	}
}

function createFakePool(max: number): Pool {
	return new Pool({
		max,
		idleTimeoutMillis: 60_000,
		Client: FakePgClient as unknown as NonNullable<PoolConfig["Client"]>,
	})
}

function administratorShutdown(message = "terminating connection due to administrator command"): Error {
	return Object.assign(new Error(message), { code: "57P01" })
}

function warningText(spy: jest.SpiedFunction<typeof console.warn>): string {
	return spy.mock.calls.map(call => call.map(part => String(part)).join(" ")).join("\n")
}

describe("database pool disconnect guards", () => {
	afterEach(() => {
		FakePgClient.latest = undefined
	})

	it("crashes an unguarded pool when an idle client receives 57P01", async () => {
		const pool = createFakePool(1)
		const client = await pool.connect()
		client.release()
		expect(pool.idleCount).toBe(1)

		const err = administratorShutdown()
		expect(() => client.emit("error", err)).toThrow(/terminating connection due to administrator command/)

		await pool.end()
	})

	it("drops the idle client, logs a warning, and serves the next checkout", async () => {
		const pool = createFakePool(2)
		attachDatabasePoolGuards(pool)
		const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined)
		try {
			const first = await pool.connect()
			const second = await pool.connect()
			first.release()
			second.release()
			expect(pool.idleCount).toBe(2)

			const err = administratorShutdown(
				"terminating connection due to administrator command postgres://pool_user:s3cret-password@db.internal/app"
			)
			expect(() => first.emit("error", err)).not.toThrow()

			expect(pool.idleCount).toBe(1)
			expect(pool.totalCount).toBe(1)
			expect(process.exitCode).toBeUndefined()

			const logged = warningText(warn)
			expect(logged).toContain("57P01")
			expect(logged).toContain("terminating connection due to administrator command")
			expect(logged).toContain("[redacted-connection-string]")
			expect(logged).not.toContain("s3cret-password")
			expect(logged).not.toContain("postgres://")

			const fresh = await pool.connect()
			expect(fresh).not.toBe(first)
			fresh.release()
		} finally {
			warn.mockRestore()
			await pool.end()
		}
	})

	it("rejects an in-flight query with 57P01 and checks out a fresh client", async () => {
		const pool = createFakePool(1)
		attachDatabasePoolGuards(pool)
		const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined)
		try {
			const pending = pool.query("select 1")
			const active = FakePgClient.latest
			expect(active).toBeDefined()
			active!.emit("error", administratorShutdown())

			await expect(pending).rejects.toMatchObject({ code: "57P01" })
			expect(pool.totalCount).toBe(0)
			expect(process.exitCode).toBeUndefined()
			expect(warningText(warn)).toContain("57P01")

			const fresh = await pool.connect()
			expect(fresh).not.toBe(active)
			fresh.release()
		} finally {
			warn.mockRestore()
			await pool.end()
		}
	})

	it("survives 57P01 on a checked-out client and discards it on release", async () => {
		const pool = createFakePool(1)
		attachDatabasePoolGuards(pool)
		const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined)
		try {
			const client = await pool.connect()
			expect(pool.idleCount).toBe(0)
			expect(() => client.emit("error", administratorShutdown())).not.toThrow()
			// pg Client._handleErrorEvent clears _queryable before emitting. Mirror that
			// so release() takes the pool's existing "not queryable" discard path.
			;(client as unknown as FakePgClient)._queryable = false
			client.release()

			expect(pool.totalCount).toBe(0)
			expect(warningText(warn)).toContain("57P01")

			const fresh = await pool.connect()
			expect(fresh).not.toBe(client)
			fresh.release()
		} finally {
			warn.mockRestore()
			await pool.end()
		}
	})

	it("wires the guards onto the shared production pool", async () => {
		const url = `postgres://pool-guard:s3cret-password@127.0.0.1:9/pool_guard_${Math.random().toString(16).slice(2)}`
		createDBClient(url)
		const pool = getDBPool(url)
		const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined)
		const errorLog = jest.spyOn(console, "error").mockImplementation(() => undefined)
		try {
			expect(pool.listenerCount("error")).toBeGreaterThan(0)
			expect(pool.listenerCount("connect")).toBeGreaterThan(0)
			expect(() => pool.emit("error", administratorShutdown())).not.toThrow()
			expect(process.exitCode).toBeUndefined()
			const logged = warningText(warn)
			expect(logged).toContain("57P01")
			expect(logged).not.toContain("s3cret-password")
			expect(errorLog).not.toHaveBeenCalled()
		} finally {
			warn.mockRestore()
			errorLog.mockRestore()
			await pool.end()
		}
	})

	it("wires the same guards onto the ENB backup pool", async () => {
		resetEnbBackupDbForTests()
		const url = `postgres://backup-guard:s3cret-password@127.0.0.1:9/backup_guard_${Math.random().toString(16).slice(2)}`
		const backup = getEnbBackupDb(url)
		expect(backup).not.toBeNull()
		const pool = backup!.$client as Pool
		try {
			expect(pool.listenerCount("error")).toBeGreaterThan(0)
			expect(pool.listenerCount("connect")).toBeGreaterThan(0)
			expect(pool.options.max).toBe(10)
		} finally {
			resetEnbBackupDbForTests()
			await pool.end()
		}
	})
})
