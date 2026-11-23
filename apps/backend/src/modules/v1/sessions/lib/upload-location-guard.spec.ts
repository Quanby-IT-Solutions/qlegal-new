import { ORPCError } from "@orpc/server"
import { gte } from "drizzle-orm"

import {
	UPLOAD_LOCATION_VERIFICATION_REQUIRED_CODE,
	UPLOAD_LOCATION_VERIFICATION_REQUIRED_MESSAGE,
} from "@repo/contracts"

import { db } from "@/common/database/database.client"
import { recordUploadLocationEvent } from "@/common/metrics/observe-location-verdict"
import { env } from "@/config/env.config"

import {
	assertUploadLocationVerified,
	hasRecentAllowedUploadLocation,
	isUploadLocationEnforcementEnabled,
	resolveClientIsInPhilippinesFromUploadAudit,
	UPLOAD_LOCATION_AUDIT_EVENT,
} from "./upload-location-guard"

jest.mock("drizzle-orm", () => {
	const actual = jest.requireActual("drizzle-orm")
	return { ...actual, gte: jest.fn(actual.gte) }
})
jest.mock("@/common/database/database.client", () => ({ db: { select: jest.fn() } }))
jest.mock("@/common/metrics/observe-location-verdict", () => ({
	recordUploadLocationEvent: jest.fn(),
}))
jest.mock("@/config/env.config", () => ({
	env: {
		NODE_ENV: "test",
		SESSION_UPLOAD_LOCATION_ENFORCEMENT_ENABLED: undefined as string | undefined,
		SESSION_UPLOAD_LOCATION_TOKEN_TTL_MIN: 30 as number | undefined,
		SESSION_DEV_RELAX_LOCATION: undefined as string | undefined,
	},
}))

const mutableEnv = env as unknown as Record<string, unknown>
const NOW = new Date("2026-11-13T08:00:00.000Z")

function mockRecords(rows: Array<{ id: string } | { payload: unknown; occurredAt: Date }>) {
	const limit = jest.fn(async () => rows)
	;(db.select as jest.Mock).mockReturnValue({
		from: () => ({ where: () => ({ orderBy: () => ({ limit }) }) }),
	})
	return limit
}

async function rejection(promise: Promise<unknown>): Promise<ORPCError<string, unknown>> {
	try {
		await promise
	} catch (error) {
		return error as ORPCError<string, unknown>
	}
	throw new Error("expected the guard to reject")
}

describe("upload location guard", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		jest.useFakeTimers().setSystemTime(NOW)
		mutableEnv.NODE_ENV = "test"
		mutableEnv.SESSION_UPLOAD_LOCATION_ENFORCEMENT_ENABLED = undefined
		mutableEnv.SESSION_UPLOAD_LOCATION_TOKEN_TTL_MIN = 30
		mutableEnv.SESSION_DEV_RELAX_LOCATION = undefined
		mockRecords([])
	})
	afterEach(() => jest.useRealTimers())

	describe("flag off (default)", () => {
		it.each([undefined, "false", "TRUE", "1", ""])(
			"is off for %p: no lookup, no error (AC-46)",
			async value => {
				mutableEnv.SESSION_UPLOAD_LOCATION_ENFORCEMENT_ENABLED = value
				expect(isUploadLocationEnforcementEnabled()).toBe(false)
				await expect(
					assertUploadLocationVerified({
						userId: "u1",
						appointmentPurpose: "notarization",
						caller: "create",
					})
				).resolves.toBeUndefined()
				expect(db.select).not.toHaveBeenCalled()
			}
		)
	})

	describe("flag on", () => {
		beforeEach(() => {
			mutableEnv.SESSION_UPLOAD_LOCATION_ENFORCEMENT_ENABLED = "true"
		})

		it.each(["notarization", undefined, null])(
			"rejects purpose %p with no record, with the stable code and message (AC-30, AC-40)",
			async purpose => {
				const error = await rejection(
					assertUploadLocationVerified({
						userId: "u1",
						appointmentPurpose: purpose,
						caller: "create",
					})
				)
				expect(error).toBeInstanceOf(ORPCError)
				expect(error.code).toBe("FORBIDDEN")
				expect(error.message).toBe(UPLOAD_LOCATION_VERIFICATION_REQUIRED_MESSAGE)
				expect(error.message).toBe("Please verify your location again to submit this request.")
				expect(error.data).toEqual({ code: UPLOAD_LOCATION_VERIFICATION_REQUIRED_CODE })
				expect(UPLOAD_LOCATION_VERIFICATION_REQUIRED_CODE).toBe(
					"UPLOAD_LOCATION_VERIFICATION_REQUIRED"
				)
				expect(recordUploadLocationEvent).toHaveBeenCalledWith({
					event: "enforcement_rejected",
					reason: "create",
				})
			}
		)

		it("never checks a consultation: no lookup, no error (AC-31, AC-56)", async () => {
			await expect(
				assertUploadLocationVerified({
					userId: "u1",
					appointmentPurpose: "consultation",
					caller: "create",
				})
			).resolves.toBeUndefined()
			expect(db.select).not.toHaveBeenCalled()
		})

		it("passes when an allowed record exists (AC-35)", async () => {
			mockRecords([{ id: "evt-1" }])
			await expect(
				assertUploadLocationVerified({
					userId: "u1",
					appointmentPurpose: "notarization",
					caller: "enterprise_intake",
				})
			).resolves.toBeUndefined()
			expect(recordUploadLocationEvent).not.toHaveBeenCalled()
		})

		it("labels the rejection metric with the caller", async () => {
			await rejection(
				assertUploadLocationVerified({
					userId: "u1",
					appointmentPurpose: "notarization",
					caller: "enterprise_intake",
				})
			)
			expect(recordUploadLocationEvent).toHaveBeenCalledWith({
				event: "enforcement_rejected",
				reason: "enterprise_intake",
			})
		})
	})

	describe("record lookup", () => {
		it("only matches allowed rows of the upload event type, for this user, inside the TTL (AC-36, AC-37)", async () => {
			expect(UPLOAD_LOCATION_AUDIT_EVENT).toBe("upload_location_verify")
			expect(UPLOAD_LOCATION_AUDIT_EVENT).not.toBe("session_location_verify")
			const limit = mockRecords([])
			await expect(hasRecentAllowedUploadLocation("u1")).resolves.toBe(false)
			expect(limit).toHaveBeenCalledWith(1)
			const cutoff = (gte as jest.Mock).mock.calls.at(-1)![1] as Date
			// 30 minute TTL: a record 29 minutes old is inside the window, 31 minutes old is outside.
			expect(NOW.getTime() - cutoff.getTime()).toBe(30 * 60_000)
			expect(NOW.getTime() - 29 * 60_000).toBeGreaterThan(cutoff.getTime())
			expect(NOW.getTime() - 31 * 60_000).toBeLessThan(cutoff.getTime())
		})

		it.each([
			[5, 5],
			[undefined, 30],
			[Number.NaN, 30],
			[0, 30],
		])(
			"TTL env %p resolves to %p minutes and never yields an invalid cutoff",
			async (ttl, minutes) => {
				mutableEnv.SESSION_UPLOAD_LOCATION_TOKEN_TTL_MIN = ttl
				mockRecords([])
				await hasRecentAllowedUploadLocation("u1")
				const cutoff = (gte as jest.Mock).mock.calls.at(-1)![1] as Date
				expect(Number.isNaN(cutoff.getTime())).toBe(false)
				expect(NOW.getTime() - cutoff.getTime()).toBe(minutes * 60_000)
			}
		)

		it("honors the development-only relax switch, and only in development", async () => {
			mutableEnv.SESSION_DEV_RELAX_LOCATION = "true"
			mutableEnv.NODE_ENV = "production"
			mockRecords([])
			await expect(hasRecentAllowedUploadLocation("u1")).resolves.toBe(false)
			mutableEnv.NODE_ENV = "development"
			await expect(hasRecentAllowedUploadLocation("u1")).resolves.toBe(true)
		})
	})

	describe("resolveClientIsInPhilippinesFromUploadAudit", () => {
		it("returns false for outside_philippines even when allowed is false", async () => {
			mockRecords([
				{
					payload: { allowed: false, reason: "outside_philippines", details: { isInPhilippines: false } },
					occurredAt: NOW,
				},
			])
			await expect(resolveClientIsInPhilippinesFromUploadAudit("u1", NOW)).resolves.toBe(false)
		})

		it("returns true for an allowed in-Philippines verify", async () => {
			mockRecords([
				{
					payload: { allowed: true, reason: "in_philippines", details: { isInPhilippines: true } },
					occurredAt: NOW,
				},
			])
			await expect(resolveClientIsInPhilippinesFromUploadAudit("u1", NOW)).resolves.toBe(true)
		})

		it("returns null when no definitive location row exists", async () => {
			mockRecords([])
			await expect(resolveClientIsInPhilippinesFromUploadAudit("u1", NOW)).resolves.toBeNull()
		})
	})
})
