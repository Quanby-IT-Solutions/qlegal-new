import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { DEFAULT_REN_SESSION_DURATION_MINUTES } from "@repo/contracts"

const read = (name: string) => readFileSync(path.join(__dirname, name), "utf8")

describe("client upload forms hide the session duration picker", () => {
	it("logged-in client form does not render SessionDurationPicker but still sends the default duration", () => {
		const source = read("principal-upload-document-form.tsx")
		expect(source).not.toContain("<SessionDurationPicker")
		expect(source).not.toContain("setSessionDurationMinutes(mins)")
		expect(source).toContain(": DEFAULT_REN_SESSION_DURATION_MINUTES")
		expect(source).toContain(": { durationMinutes: sessionDurationMinutes })")
		expect(source).toContain("holdMinutes={sessionDurationMinutes}")
		expect(DEFAULT_REN_SESSION_DURATION_MINUTES).toBe(30)
	})

	it("guest (landing) upload form does not render SessionDurationPicker but keeps the default duration", () => {
		const source = read("guest-upload-document-form.tsx")
		expect(source).not.toContain("<SessionDurationPicker")
		expect(source).toContain(
			"const sessionDurationMinutes: RenSessionDurationMinutes = DEFAULT_REN_SESSION_DURATION_MINUTES"
		)
		expect(source).toContain(": sessionDurationMinutes,")
		// Consultation length stays the guest's choice.
		expect(source).toContain("<ConsultationDurationPicker")
	})

	it("ENP send-quote dialog still shows SessionDurationPicker", () => {
		expect(read("send-review-quote-dialog.tsx")).toContain("<SessionDurationPicker")
	})
})
