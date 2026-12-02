import { describe, expect, it } from "vitest"

import { HISTORY_ACTION_LABELS, historyActionIcon, historyActionLabel } from "./history-events"

const SIGNING_EVENTS = [
	"field_placed",
	"field_signed",
	"field_cleared",
	"fields_batch_signed",
	"fields_confirmed",
	"assent_accepted",
	"declined",
	"completed",
	"notarized",
	"sealed",
]

describe("qsign History actions", () => {
	it("has a label and a specific icon for every signing event", () => {
		const fallback = historyActionIcon("unknown_event")
		for (const event of SIGNING_EVENTS) {
			expect(HISTORY_ACTION_LABELS[event]).toEqual(expect.any(String))
			expect(historyActionIcon(event)).not.toBe(fallback)
		}
	})

	it("labels the ENP field confirmation readably", () => {
		expect(historyActionLabel("fields_confirmed", "fields_confirmed")).toBe(
			"ENP confirmed the signature fields"
		)
	})

	it("prefers the server label when it is readable", () => {
		expect(
			historyActionLabel("field_placed", "Signature field placed by the ENP's secretary")
		).toBe("Signature field placed by the ENP's secretary")
		expect(historyActionLabel("something_new", null)).toBe("something_new")
	})
})
