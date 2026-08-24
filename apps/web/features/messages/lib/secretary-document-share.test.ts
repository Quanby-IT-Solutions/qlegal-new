import { describe, expect, it } from "vitest"

import {
	parseSecretaryDocumentShare,
	secretaryDocumentShareDetails,
	secretaryDocumentSharePreview,
	serializeSecretaryDocumentShare,
} from "./secretary-document-share"

const share = {
	fileObjectId: "file-1",
	displayName: "deed.pdf",
	enpName: "Jane ENP",
	sourceKind: "appointments" as const,
	sourceLabel: "Deed of sale",
	status: "Confirmed",
	scheduledAt: "2026-08-19T04:00:00.000Z",
	notarizationType: "acknowledgment",
	sessionMode: "remote",
	signingMode: "live",
}

describe("secretary document share payload", () => {
	it("serializes a human preview plus structured details", () => {
		const content = serializeSecretaryDocumentShare(share)

		expect(content.startsWith("Shared “Deed of sale” for ENP Jane ENP")).toBe(true)
		expect(content).toContain("qlegal.secretary-document-share")
		expect(parseSecretaryDocumentShare(content)).toEqual(share)
	})

	it("exposes ENP, source, and request details for the bubble", () => {
		expect(secretaryDocumentSharePreview(share)).toBe("Shared “Deed of sale” for ENP Jane ENP")
		expect(secretaryDocumentShareDetails(share)).toEqual([
			{ label: "ENP", value: "Jane ENP" },
			{ label: "From", value: "Appointment" },
			{ label: "Request", value: "Deed of sale" },
			{ label: "Status", value: "Confirmed" },
			{ label: "Notarization", value: "Acknowledgment" },
			{ label: "Session", value: "Remote" },
			{ label: "Signing", value: "Live" },
			{ label: "Scheduled", value: "2026-08-19T04:00:00.000Z" },
		])
	})

	it("ignores ordinary file captions", () => {
		expect(parseSecretaryDocumentShare("deed.pdf")).toBeNull()
		expect(parseSecretaryDocumentShare("Shared a file")).toBeNull()
	})
})
