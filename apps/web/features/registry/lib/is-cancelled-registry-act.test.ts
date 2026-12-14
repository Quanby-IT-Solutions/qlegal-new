import { describe, expect, it } from "vitest"

import {
	isCancelledRegistryAct,
	registryActCanOpenNotarizedPdf,
	registryActHasNotarizedDocument,
} from "./fixtures"

describe("isCancelledRegistryAct", () => {
	it("keeps the Cancelled tag even when a document was already sealed", () => {
		expect(
			isCancelledRegistryAct({
				appointmentStatus: "cancelled",
			})
		).toBe(true)
	})

	it("is false for non-cancelled bookings", () => {
		expect(
			isCancelledRegistryAct({
				appointmentStatus: "ended",
			})
		).toBe(false)
	})
})

describe("registryActCanOpenNotarizedPdf", () => {
	it("still shows View/Download when cancelled after seal (SCP needs the PDF)", () => {
		expect(
			registryActHasNotarizedDocument({
				completionStatus: "completed",
				documentFileObjectId: "file-1",
				documentUrl: "",
			})
		).toBe(true)
		expect(
			registryActCanOpenNotarizedPdf({
				appointmentStatus: "cancelled",
				completionStatus: "completed",
				documentFileObjectId: "file-1",
				documentUrl: "/api/v1/quicksign/x/notarized-pdf",
			})
		).toBe(true)
	})

	it("hides PDF actions for incomplete cancelled slots with no sealed file", () => {
		expect(
			registryActCanOpenNotarizedPdf({
				appointmentStatus: "cancelled",
				completionStatus: "incomplete",
				documentFileObjectId: "file-1",
				documentUrl: "",
			})
		).toBe(false)
	})
})
