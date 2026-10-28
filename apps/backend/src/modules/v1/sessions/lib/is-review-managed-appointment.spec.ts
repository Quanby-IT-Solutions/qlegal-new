import { type SQL } from "drizzle-orm"
import { PgDialect } from "drizzle-orm/pg-core"

import { db } from "@/common/database/database.client"

import {
	isReviewManagedAppointment,
	loadReviewManagedParticipants,
} from "./is-review-managed-appointment"

jest.mock("@/common/database/database.client", () => ({ db: { select: jest.fn() } }))

const mockDb = db as unknown as { select: jest.Mock }

const participant = {
	role: "witness",
	email: "w@example.com",
	appearanceMode: "remote",
	modeEdited: false,
}

function mockReviewRows(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, limit }
}

/** Renders the where condition the lookup passed to drizzle as Postgres SQL. */
function renderedWhere(where: jest.Mock): { sql: string; params: unknown[] } {
	const condition = where.mock.calls[0]?.[0] as SQL
	return new PgDialect().sqlToQuery(condition)
}

describe("isReviewManagedAppointment", () => {
	beforeEach(() => mockDb.select.mockReset())

	it("is true when a review with participants points at the appointment", async () => {
		const chain = mockReviewRows([{ participants: [participant] }])

		await expect(isReviewManagedAppointment("apt-1")).resolves.toBe(true)
		expect(chain.limit).toHaveBeenCalledWith(1)
	})

	it("is false when no review with participants points at the appointment", async () => {
		mockReviewRows([])

		await expect(isReviewManagedAppointment("apt-1")).resolves.toBe(false)
	})

	it("matches the appointment as either the approved or the quote appointment, with participants", async () => {
		const chain = mockReviewRows([])

		await isReviewManagedAppointment("apt-1")

		const { sql, params } = renderedWhere(chain.where)
		// Both strings keep the OR inside the AND. drizzle-orm 1.0.0-beta.20
		// parenthesizes every operand; some other 1.0 betas do not.
		expect([
			'(("document_review_requests"."approved_appointment_id" = $1 or ' +
				'"document_review_requests"."quote_appointment_id" = $2) and ' +
				'jsonb_array_length("document_review_requests"."hybrid_participants") > 0)',
			'(((("document_review_requests"."approved_appointment_id" = $1) or ' +
				'("document_review_requests"."quote_appointment_id" = $2))) and ' +
				'(jsonb_array_length("document_review_requests"."hybrid_participants") > 0))',
		]).toContain(sql)
		expect(params).toEqual(["apt-1", "apt-1"])
	})
})

describe("loadReviewManagedParticipants", () => {
	beforeEach(() => mockDb.select.mockReset())

	it("returns the review's participants", async () => {
		mockReviewRows([{ participants: [participant] }])

		await expect(loadReviewManagedParticipants("apt-1")).resolves.toEqual([participant])
	})

	it("returns null when no review manages the appointment", async () => {
		mockReviewRows([])

		await expect(loadReviewManagedParticipants("apt-1")).resolves.toBeNull()
	})

	it("returns null when the matched row has no participants", async () => {
		mockReviewRows([{ participants: [] }])

		await expect(loadReviewManagedParticipants("apt-1")).resolves.toBeNull()
	})
})
