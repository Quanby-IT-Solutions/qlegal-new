import { describe, expect, it } from "vitest"

import { ENP_REMARKS_COMPLETED, enpRemarksForNotarialBook } from "./enp-remarks.js"

describe("enpRemarksForNotarialBook", () => {
	it("shows Completed when a notarized act has no remark", () => {
		for (const remark of [null, undefined, "", "  ", "-", "—", "–"]) {
			expect(enpRemarksForNotarialBook({ status: "notarized", remark })).toBe(ENP_REMARKS_COMPLETED)
			expect(enpRemarksForNotarialBook({ status: "completed", remark })).toBe(ENP_REMARKS_COMPLETED)
			expect(enpRemarksForNotarialBook({ status: " Notarized ", remark })).toBe(
				ENP_REMARKS_COMPLETED
			)
		}
	})

	it("keeps an explicit remark on a notarized act", () => {
		expect(
			enpRemarksForNotarialBook({
				status: "notarized",
				remark: "  Re-notarization after the notary's own error  ",
			})
		).toBe("Re-notarization")
		expect(
			enpRemarksForNotarialBook({
				status: "notarized",
				remark: "Re-notarization after the notary’s own error",
			})
		).toBe("Re-notarization")
	})

	it("leaves other statuses unchanged", () => {
		expect(
			enpRemarksForNotarialBook({
				status: "void",
				remark: "Wrong principal name",
			})
		).toBe("Wrong principal name")
		expect(
			enpRemarksForNotarialBook({
				status: "cancelled",
				remark: "Client unresponsive (no-show after session start)",
			})
		).toBe("Client unresponsive (no-show after session start)")
		expect(
			enpRemarksForNotarialBook({
				status: "not completed",
				remark: "Signing stopped before the jurat",
			})
		).toBe("Signing stopped before the jurat")
		expect(enpRemarksForNotarialBook({ status: "void", remark: null, empty: "—" })).toBe("—")
		expect(enpRemarksForNotarialBook({ status: "incomplete", remark: "-", empty: "—" })).toBe("-")
		expect(enpRemarksForNotarialBook({ status: "cancelled", remark: "—", empty: "-" })).toBe("—")
	})

	it("passes custom remarks and new rate labels through unchanged", () => {
		expect(enpRemarksForNotarialBook({ status: "notarized", remark: "Standard Rate" })).toBe(
			"Standard Rate"
		)
		expect(enpRemarksForNotarialBook({ status: "completed", remark: "Discounted Rate" })).toBe(
			"Discounted Rate"
		)
		expect(
			enpRemarksForNotarialBook({
				status: "notarized",
				remark: "Staff family courtesy at the branch",
			})
		).toBe("Staff family courtesy at the branch")
	})
})
