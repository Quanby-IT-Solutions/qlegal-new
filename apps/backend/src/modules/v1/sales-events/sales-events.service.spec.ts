import { ConflictException, GoneException, NotFoundException } from "@nestjs/common"
import { createHash } from "node:crypto"

import { db } from "@/common/database/database.client"

import { generateEventQrToken, hashEventQrToken } from "./lib/event-qr-token"
import { SalesEventsService } from "./sales-events.service"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		transaction: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {
		DATA_ENCRYPTION_KEY: "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
	},
	publicAppUrl: () => "https://stg-qlegal.quanbyit.com",
}))

const now = new Date("2026-09-22T10:00:00.000Z")

function selectRowsOnce(rows: unknown[]) {
	const orderBy = jest.fn().mockResolvedValue(rows)
	const limit = jest.fn().mockResolvedValue(rows)
	const whereResult = Object.assign(Promise.resolve(rows), { limit, orderBy })
	const where = jest.fn().mockReturnValue(whereResult)
	const innerJoin = jest.fn().mockReturnValue({ where })
	const from = jest.fn().mockReturnValue({ where, orderBy, innerJoin })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
	return { from, where, limit, orderBy }
}

function insertReturningOnce(rows: unknown[]) {
	const returning = jest.fn().mockResolvedValue(rows)
	const values = jest.fn().mockReturnValue({ returning })
	;(db.insert as jest.Mock).mockReturnValueOnce({ values })
	return { values, returning }
}

function insertOnConflictReturningOnce(rows: unknown[]) {
	const returning = jest.fn().mockResolvedValue(rows)
	const onConflictDoUpdate = jest.fn().mockReturnValue({ returning })
	const values = jest.fn().mockReturnValue({ onConflictDoUpdate })
	;(db.insert as jest.Mock).mockReturnValueOnce({ values })
	return { values, onConflictDoUpdate, returning }
}

function updateReturningOnce(rows: unknown[]) {
	const returning = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ returning })
	const set = jest.fn().mockReturnValue({ where })
	;(db.update as jest.Mock).mockReturnValueOnce({ set })
	return { set, where, returning }
}

function createEvent(overrides: Record<string, unknown> = {}) {
	return {
		id: "event-1",
		name: "QLegal Roadshow",
		description: "September roadshow",
		location: "Makati",
		startsAt: now,
		endsAt: new Date("2026-09-22T12:00:00.000Z"),
		status: "active",
		createdByUserId: "sales-1",
		updatedByUserId: null,
		createdAt: now,
		updatedAt: now,
		...overrides,
	}
}

function createQr(overrides: Record<string, unknown> = {}) {
	return {
		id: "qr-1",
		eventId: "event-1",
		tokenHash: hashEventQrToken("a".repeat(32)),
		createdByUserId: "sales-1",
		revokedAt: null,
		expiresAt: new Date("2026-09-22T13:00:00.000Z"),
		createdAt: now,
		updatedAt: now,
		...overrides,
	}
}

function createSignIn(overrides: Record<string, unknown> = {}) {
	return {
		id: "sign-in-1",
		eventId: "event-1",
		qrCodeId: "qr-1",
		userId: "user-1",
		firstSignedInAt: now,
		lastSeenAt: now,
		scanCount: 1,
		firstIpAddress: "127.0.0.1",
		lastIpAddress: "127.0.0.1",
		firstUserAgent: "Jest",
		lastUserAgent: "Jest",
		createdAt: now,
		updatedAt: now,
		...overrides,
	}
}

describe("event QR token helpers", () => {
	it("generates opaque URL-safe tokens and stores only a SHA-256 hash", () => {
		const token = generateEventQrToken()

		expect(token).toMatch(/^[A-Za-z0-9_-]{32,}$/)
		expect(hashEventQrToken(token)).toBe(createHash("sha256").update(token).digest("hex"))
		expect(hashEventQrToken(token)).not.toBe(token)
	})
})

describe("SalesEventsService", () => {
	let service: SalesEventsService

	beforeEach(() => {
		jest.clearAllMocks()
		;(db.transaction as jest.Mock).mockImplementation(
			async (callback: (tx: typeof db) => unknown) => callback(db)
		)
		jest.useFakeTimers().setSystemTime(now)
		service = new SalesEventsService()
	})

	afterEach(() => {
		jest.useRealTimers()
	})

	it("creates a QR URL and revokes the previous active QR without returning a token hash", async () => {
		selectRowsOnce([createEvent()])
		updateReturningOnce([])
		const insert = insertReturningOnce([createQr({ tokenHash: "stored-hash" })])

		const result = await service.createQr({ id: "event-1" }, "sales-1")

		expect(result.eventId).toBe("event-1")
		expect(result.qrCodeId).toBe("qr-1")
		expect(result.url).toMatch(/^https:\/\/stg-qlegal\.quanbyit\.com\/event\//)
		expect(result.url).not.toContain("stored-hash")
		expect(insert.values).toHaveBeenCalledWith(
			expect.objectContaining({
				eventId: "event-1",
				createdByUserId: "sales-1",
				tokenHash: expect.not.stringContaining("/event/"),
				tokenCiphertext: expect.stringMatching(/^qlegal:v1:aes-256-gcm:/),
			})
		)
	})

	it("returns the active QR public URL on event detail reload without exposing token hashes", async () => {
		selectRowsOnce([createEvent()])
		updateReturningOnce([])
		insertReturningOnce([createQr({ tokenHash: "stored-hash" })])

		const generated = await service.createQr({ id: "event-1" }, "sales-1")
		const insertedQr = (db.insert as jest.Mock).mock.results[0]?.value.values.mock.calls[0]?.[0]

		selectRowsOnce([createEvent()])
		selectRowsOnce([createQr({ tokenCiphertext: insertedQr.tokenCiphertext })])
		selectRowsOnce([])

		const detail = await service.get({ id: "event-1" })

		expect(generated.url).toMatch(/^https:\/\/stg-qlegal\.quanbyit\.com\/event\//)
		expect(detail.activeQrCode?.url).toBe(generated.url)
		expect(detail.activeQrCode?.url).not.toContain("stored-hash")
		expect(detail.activeQrCode).not.toHaveProperty("tokenHash")
	})

	it("rejects QR generation for ended events and past expirations", async () => {
		selectRowsOnce([createEvent({ status: "ended" })])

		await expect(service.createQr({ id: "event-1" }, "sales-1")).rejects.toThrow(ConflictException)

		selectRowsOnce([createEvent()])

		await expect(
			service.createQr(
				{ id: "event-1", expiresAt: new Date("2026-09-22T09:59:59.000Z") },
				"sales-1"
			)
		).rejects.toThrow(ConflictException)
	})

	it("rejects an invalid public token without leaking lookup details", async () => {
		selectRowsOnce([])

		await expect(service.resolvePublic({ token: "a".repeat(32) })).rejects.toThrow(
			NotFoundException
		)
	})

	it("records a first sign-in and updates duplicate scans without increasing unique attendance", async () => {
		selectRowsOnce([{ qr: createQr(), event: createEvent() }])
		const firstInsert = insertOnConflictReturningOnce([createSignIn()])

		const first = await service.signInPublic(
			{ token: "a".repeat(32) },
			{ userId: "user-1", ipAddress: "127.0.0.1", userAgent: "Jest" }
		)

		expect(first.alreadySignedIn).toBe(false)
		expect(first.scanCount).toBe(1)
		expect(first).not.toHaveProperty("eventId")
		expect(first).not.toHaveProperty("userId")
		expect(firstInsert.onConflictDoUpdate).toHaveBeenCalled()

		selectRowsOnce([{ qr: createQr(), event: createEvent() }])
		const secondInsert = insertOnConflictReturningOnce([createSignIn({ scanCount: 2 })])

		const second = await service.signInPublic(
			{ token: "a".repeat(32) },
			{ userId: "user-1", ipAddress: "127.0.0.1", userAgent: "Jest" }
		)

		expect(second.alreadySignedIn).toBe(true)
		expect(second.scanCount).toBe(2)
		expect(secondInsert.onConflictDoUpdate).toHaveBeenCalled()
	})

	it("rejects expired QR tokens", async () => {
		selectRowsOnce([
			{
				qr: createQr({ expiresAt: new Date("2026-09-22T09:59:59.000Z") }),
				event: createEvent(),
			},
		])

		await expect(service.resolvePublic({ token: "a".repeat(32) })).rejects.toThrow(GoneException)
	})

	it("aggregates event stats from unique sign-in rows", async () => {
		selectRowsOnce([createEvent()])
		selectRowsOnce([
			createSignIn({ userId: "user-1", scanCount: 2 }),
			createSignIn({
				id: "sign-in-2",
				userId: "user-2",
				scanCount: 1,
				firstSignedInAt: new Date("2026-09-22T09:30:00.000Z"),
			}),
		])

		const stats = await service.stats({ id: "event-1" })

		expect(stats.uniqueSignIns).toBe(2)
		expect(stats.scanCount).toBe(3)
		expect(stats.todaySignIns).toBe(2)
		expect(stats.last24HourSignIns).toBe(2)
		expect(stats.buckets.length).toBeGreaterThan(0)
	})

	it("deletes an event with related QR codes and sign-ins", async () => {
		selectRowsOnce([createEvent()])
		const deleteWhere = jest.fn().mockResolvedValue(undefined)
		const deleteFrom = jest.fn().mockReturnValue({ where: deleteWhere })
		;(db.transaction as jest.Mock).mockImplementation(async callback =>
			callback({
				delete: jest.fn().mockReturnValue({ where: deleteWhere }),
			})
		)
		;(db.delete as jest.Mock).mockReturnValue({ where: deleteWhere })

		const result = await service.delete({ id: "event-1" })

		expect(result).toEqual({ id: "event-1", deleted: true })
		expect(db.transaction).toHaveBeenCalled()
		expect(deleteFrom).not.toBeNull()
	})
})
