import { ORPCError } from "@orpc/server"

import { resolveCreateProposedSlots } from "./resolve-create-proposed-slots"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
			this.code = code
		}
	},
}))

const REQUESTED = "2026-10-22T01:00:00.000Z"

describe("resolveCreateProposedSlots", () => {
	it("stores a notarization's preferred time when proposed slots are empty", () => {
		expect(
			resolveCreateProposedSlots({
				appointmentPurpose: "notarization",
				proposedSlots: [],
				scheduledNotarizationAt: REQUESTED,
			})
		).toEqual([REQUESTED])
	})

	it("treats a missing purpose as notarization", () => {
		expect(
			resolveCreateProposedSlots({
				scheduledNotarizationAt: "2026-10-22T01:00:00.000Z",
			})
		).toEqual([REQUESTED])
	})

	it("keeps an explicit notarization slot instead of replacing it", () => {
		const firmSlot = "2026-11-01T02:00:00.000Z"
		expect(
			resolveCreateProposedSlots({
				appointmentPurpose: "notarization",
				proposedSlots: [firmSlot],
				scheduledNotarizationAt: REQUESTED,
			})
		).toEqual([firmSlot])
	})

	it("leaves consultation slots unchanged and ignores scheduledNotarizationAt", () => {
		const consultationSlot = "2026-10-08T06:00:00.000Z"
		expect(
			resolveCreateProposedSlots({
				appointmentPurpose: "consultation",
				proposedSlots: [consultationSlot],
				scheduledNotarizationAt: REQUESTED,
			})
		).toEqual([consultationSlot])
		expect(
			resolveCreateProposedSlots({
				appointmentPurpose: "consultation",
				proposedSlots: [],
				scheduledNotarizationAt: REQUESTED,
			})
		).toEqual([])
	})

	it("returns an empty list when a notarization has no preferred time", () => {
		expect(
			resolveCreateProposedSlots({
				appointmentPurpose: "notarization",
				proposedSlots: [],
				scheduledNotarizationAt: "   ",
			})
		).toEqual([])
	})

	it("rejects an invalid preferred time", () => {
		expect(() =>
			resolveCreateProposedSlots({
				appointmentPurpose: "notarization",
				proposedSlots: [],
				scheduledNotarizationAt: "not-a-date",
			})
		).toThrow(ORPCError)
	})
})
