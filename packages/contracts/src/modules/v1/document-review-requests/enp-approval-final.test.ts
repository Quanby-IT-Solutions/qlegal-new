import { describe, expect, it } from "vitest"

import {
	finalizeLegacyEnpApproval,
	isLegacyPendingClientAcceptance,
	legacyClientAcceptanceStamp,
} from "./enp-approval-final.js"

const NOW = new Date("2026-10-31T12:00:00.000Z")

describe("ENP approval is final", () => {
	const legacy = {
		status: "pending",
		initiatedBy: "client" as const,
		enpUserId: "enp-1",
		clientAcceptedEnpAt: null,
	}

	it("stamps a pending client assignment and keeps that ENP", () => {
		expect(isLegacyPendingClientAcceptance(legacy)).toBe(true)
		expect(legacyClientAcceptanceStamp(legacy, NOW)).toEqual(NOW)

		const finalized = finalizeLegacyEnpApproval(legacy, NOW)
		expect(finalized.enpUserId).toBe("enp-1")
		expect(finalized.status).toBe("pending")
		expect(finalized.clientAcceptedEnpAt).toEqual(NOW)
		expect(isLegacyPendingClientAcceptance(finalized)).toBe(false)
	})

	it("treats a missing initiatedBy as a client upload", () => {
		const row = { status: "pending", enpUserId: "enp-9", clientAcceptedEnpAt: null }
		expect(legacyClientAcceptanceStamp(row, NOW)).toEqual(NOW)
	})

	it("is idempotent once the approval is already final", () => {
		const stamped = { ...legacy, clientAcceptedEnpAt: "2026-10-01T00:00:00.000Z" }
		expect(isLegacyPendingClientAcceptance(stamped)).toBe(false)
		expect(legacyClientAcceptanceStamp(stamped, NOW)).toBeNull()
		expect(finalizeLegacyEnpApproval(stamped, NOW)).toBe(stamped)
	})

	it("leaves ENP-prepared uploads, the open pool, and later statuses alone", () => {
		expect(legacyClientAcceptanceStamp({ ...legacy, initiatedBy: "enp" }, NOW)).toBeNull()
		expect(legacyClientAcceptanceStamp({ ...legacy, enpUserId: null }, NOW)).toBeNull()
		expect(
			legacyClientAcceptanceStamp({ ...legacy, status: "open", enpUserId: null }, NOW)
		).toBeNull()
		expect(legacyClientAcceptanceStamp({ ...legacy, status: "quote_sent" }, NOW)).toBeNull()
		expect(legacyClientAcceptanceStamp({ ...legacy, status: "approved" }, NOW)).toBeNull()
	})
})
