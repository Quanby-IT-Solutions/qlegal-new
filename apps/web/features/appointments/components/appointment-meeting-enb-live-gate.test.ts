import { readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

import { shouldPromptClientForPendingEnb } from "@/features/appointments/lib/enb-signing-ux"

describe("appointment-meeting-content ENB modal by signing mode", () => {
	const source = readFileSync(join(__dirname, "appointment-meeting-content.tsx"), "utf8")

	it("does not auto-open the ENB pad modal for pure live (non-presigned) sessions", () => {
		expect(source).toMatch(/hasPreSignedMeetingDocuments/)
		expect(source).toMatch(/hasPreSignedMeetingDocuments &&\s*\n\s*event\.status === "active"/)
		expect(source).toMatch(/hasPreSignedDocuments:\s*hasPreSignedMeetingDocuments/)
		expect(
			shouldPromptClientForPendingEnb({
				isConsultation: false,
				pendingForMe: 1,
				enbSigningStatus: "active",
				hasPreSignedDocuments: false,
			})
		).toBe(false)
	})

	it("still auto-opens the ENB pad modal after a pre-signed document signature", () => {
		// Websocket + effect both require pre-signed docs + pending pad rows.
		expect(source).toMatch(/hasPreSignedMeetingDocuments &&\s*\n\s*event\.status === "active"/)
		expect(source).toMatch(/setEnbModalOpen\(true\)/)
		expect(
			shouldPromptClientForPendingEnb({
				isConsultation: false,
				pendingForMe: 1,
				enbSigningStatus: "active",
				hasPreSignedDocuments: true,
			})
		).toBe(true)
	})
})
