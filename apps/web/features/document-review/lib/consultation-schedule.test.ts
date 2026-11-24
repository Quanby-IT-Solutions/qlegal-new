import { describe, expect, it } from "vitest"

import {
	formatConsultationSchedule,
	isFutureSlot,
	isSameSlot,
	manilaTodayDateKey,
	resolveConsultationScheduleDisplay,
	resolveConsultationTimeDecision,
	splitManilaIso,
	toManilaIso,
} from "./consultation-schedule"

describe("consultation schedule helpers", () => {
	it("converts Manila wall-clock date/time to UTC ISO", () => {
		expect(toManilaIso("2026-10-08", "14:00")).toBe("2026-10-08T06:00:00.000Z")
		expect(toManilaIso("2026-10-08", "00:30")).toBe("2026-10-07T16:30:00.000Z")
	})

	it("returns null for incomplete input", () => {
		expect(toManilaIso("", "14:00")).toBeNull()
		expect(toManilaIso("2026-10-08", "")).toBeNull()
	})

	it("splits a UTC ISO back into Manila date/time", () => {
		expect(splitManilaIso("2026-10-07T16:30:00.000Z")).toEqual({
			date: "2026-10-08",
			time: "00:30",
		})
		expect(splitManilaIso(null)).toEqual({ date: "", time: "" })
	})

	it("computes today in Manila", () => {
		expect(manilaTodayDateKey(new Date("2026-10-06T17:00:00.000Z"))).toBe("2026-10-07")
	})

	it("detects future slots", () => {
		const now = Date.parse("2026-10-06T00:00:00.000Z")
		expect(isFutureSlot("2026-10-06T01:00:00.000Z", now)).toBe(true)
		expect(isFutureSlot("2026-10-05T23:00:00.000Z", now)).toBe(false)
		expect(isFutureSlot("not-a-date", now)).toBe(false)
		expect(isFutureSlot(null, now)).toBe(false)
	})

	it("compares slots by instant", () => {
		expect(isSameSlot("2026-10-08T06:00:00.000Z", "2026-10-08T14:00:00+08:00")).toBe(true)
		expect(isSameSlot("2026-10-08T06:00:00.000Z", "2026-10-08T06:30:00.000Z")).toBe(false)
	})

	it("records when the ENP changes the client's requested time", () => {
		const requested = "2026-10-08T06:00:00.000Z"
		expect(resolveConsultationTimeDecision(requested, requested)).toEqual({
			clientTimeDecision: "accept_client_time",
			reviewerProposedSlot: undefined,
		})
		expect(resolveConsultationTimeDecision(requested, "2026-10-08T07:00:00.000Z")).toEqual({
			clientTimeDecision: "propose_another_time",
			reviewerProposedSlot: "2026-10-08T07:00:00.000Z",
		})
	})

	it("formats schedule with optional duration", () => {
		const label = formatConsultationSchedule("2026-10-08T06:00:00.000Z", 60)
		expect(label).toContain("Oct 8")
		expect(label).toContain("2:00")
		expect(label).toContain("1 hour")
		expect(formatConsultationSchedule("2026-10-08T06:00:00.000Z")).not.toContain("hour")
	})
})

describe("resolveConsultationScheduleDisplay", () => {
	const requested = "2026-10-08T06:00:00.000Z"

	it("ignores notarization requests", () => {
		expect(
			resolveConsultationScheduleDisplay({
				appointmentPurpose: "notarization",
				status: "pending",
				proposedSlots: [requested],
			})
		).toBeNull()
	})

	it("shows the requested time before a quote", () => {
		expect(
			resolveConsultationScheduleDisplay({
				appointmentPurpose: "consultation",
				status: "open",
				proposedSlots: [requested],
			})
		).toEqual({ headlineIso: requested, kind: "requested", changedFromIso: null })
	})

	it("shows the quoted time and flags a change from the request", () => {
		const quoted = "2026-10-09T02:00:00.000Z"
		expect(
			resolveConsultationScheduleDisplay({
				appointmentPurpose: "consultation",
				status: "quote_sent",
				proposedSlots: [requested],
				quoteScheduledAt: quoted,
			})
		).toEqual({ headlineIso: quoted, kind: "quoted", changedFromIso: requested })
	})

	it("does not flag a change when the lawyer kept the requested time", () => {
		expect(
			resolveConsultationScheduleDisplay({
				appointmentPurpose: "consultation",
				status: "quote_sent",
				proposedSlots: [requested],
				quoteScheduledAt: "2026-10-08T14:00:00+08:00",
			})?.changedFromIso
		).toBeNull()
	})

	it("hides the summary once approved", () => {
		expect(
			resolveConsultationScheduleDisplay({
				appointmentPurpose: "consultation",
				status: "approved",
				proposedSlots: [requested],
				quoteScheduledAt: requested,
			})
		).toBeNull()
	})
})
