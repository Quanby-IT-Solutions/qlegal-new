import { describe, expect, it } from "vitest"

import {
	canCancelRenInSessionAppointment,
	isRenLikeSessionMode,
	REN_IN_SESSION_CANCEL_FEE_NOTICE,
} from "./ren-in-session-cancel"

describe("ren in-session cancel helpers", () => {
	it("treats remote and hybrid as REN-like", () => {
		expect(isRenLikeSessionMode("remote")).toBe(true)
		expect(isRenLikeSessionMode("hybrid")).toBe(true)
		expect(isRenLikeSessionMode("in_person")).toBe(false)
		expect(isRenLikeSessionMode(null)).toBe(false)
	})

	it("only allows cancel while the REN-like meeting is in session", () => {
		expect(
			canCancelRenInSessionAppointment({ status: "in_session", sessionMode: "remote" })
		).toBe(true)
		expect(
			canCancelRenInSessionAppointment({ status: "in_session", sessionMode: "hybrid" })
		).toBe(true)
		expect(
			canCancelRenInSessionAppointment({ status: "confirmed", sessionMode: "remote" })
		).toBe(false)
		expect(
			canCancelRenInSessionAppointment({ status: "in_session", sessionMode: "in_person" })
		).toBe(false)
	})

	it("blocks cancel once notarization ENB signing is completed", () => {
		expect(
			canCancelRenInSessionAppointment({
				status: "in_session",
				sessionMode: "remote",
				appointmentPurpose: "notarization",
				enbSigningStatus: "completed",
			})
		).toBe(false)
		expect(
			canCancelRenInSessionAppointment({
				status: "in_session",
				sessionMode: "hybrid",
				enbSigningStatus: "completed",
			})
		).toBe(false)
	})

	it("still allows cancel for consultations even if enbSigningStatus is completed", () => {
		expect(
			canCancelRenInSessionAppointment({
				status: "in_session",
				sessionMode: "remote",
				appointmentPurpose: "consultation",
				enbSigningStatus: "completed",
			})
		).toBe(true)
	})

	it("keeps the non-refundable fee / reschedule notice", () => {
		expect(REN_IN_SESSION_CANCEL_FEE_NOTICE).toMatch(/non-refundable/i)
		expect(REN_IN_SESSION_CANCEL_FEE_NOTICE).toMatch(/schedule or reschedule/i)
		expect(REN_IN_SESSION_CANCEL_FEE_NOTICE).toMatch(/ENP/)
	})
})
