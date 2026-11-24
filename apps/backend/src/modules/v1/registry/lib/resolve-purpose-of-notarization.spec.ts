import {
	resolvePartySigningLocations,
	resolvePreSignedFacts,
	resolvePurposesOfNotarization,
} from "./resolve-purpose-of-notarization"

const review = {
	reviewRequestId: "review-1",
	approvedAppointmentId: "appt-1",
	quoteAppointmentId: null,
}

describe("resolvePurposesOfNotarization", () => {
	it("matches the review file when the act still points at it", () => {
		const purposes = resolvePurposesOfNotarization({
			acts: [{ id: "act-1", appointmentId: "appt-1", documentFileObjectId: "review-file" }],
			appointments: [{ id: "appt-1", parentAppointmentId: null }],
			reviews: [review],
			reviewFiles: [
				{
					reviewRequestId: "review-1",
					fileObjectId: "review-file",
					displayName: "Affidavit.pdf",
					purposeOfNotarization: "Bank requirement",
					sha256: "hash",
				},
			],
			appointmentDocuments: [],
			fileHashes: [],
		})

		expect(purposes.get("act-1")).toBe("Bank requirement")
	})

	it("matches a copied meeting file by display name", () => {
		const purposes = resolvePurposesOfNotarization({
			acts: [{ id: "act-1", appointmentId: "appt-1", documentFileObjectId: "meeting-file" }],
			appointments: [{ id: "appt-1", parentAppointmentId: null }],
			reviews: [review],
			reviewFiles: [
				{
					reviewRequestId: "review-1",
					fileObjectId: "review-file",
					displayName: " Affidavit of Loss.pdf ",
					purposeOfNotarization: "Bank requirement",
					sha256: "original-hash",
				},
			],
			appointmentDocuments: [
				{
					appointmentId: "appt-1",
					fileObjectId: "meeting-file",
					displayName: "Affidavit of Loss.pdf",
				},
			],
			fileHashes: [{ id: "meeting-file", sha256: "copy-hash" }],
		})

		expect(purposes.get("act-1")).toBe("Bank requirement")
	})

	it("matches a copied meeting file by hash", () => {
		const purposes = resolvePurposesOfNotarization({
			acts: [
				{
					id: "act-1",
					appointmentId: "appt-1",
					documentFileObjectId: "meeting-file",
				},
			],
			appointments: [{ id: "appt-1", parentAppointmentId: null }],
			reviews: [review],
			reviewFiles: [
				{
					reviewRequestId: "review-1",
					fileObjectId: "review-file",
					displayName: "Affidavit.pdf",
					purposeOfNotarization: "Bank requirement",
					sha256: "same-hash",
				},
			],
			appointmentDocuments: [
				{
					appointmentId: "appt-1",
					fileObjectId: "meeting-file",
					displayName: "Affidavit.pdf",
				},
			],
			fileHashes: [{ id: "meeting-file", sha256: "same-hash" }],
		})

		expect(purposes.get("act-1")).toBe("Bank requirement")
	})

	it("keeps a distinct purpose for each copied file", () => {
		const purposes = resolvePurposesOfNotarization({
			acts: [
				{ id: "act-1", appointmentId: "appt-1", documentFileObjectId: "meeting-a" },
				{ id: "act-2", appointmentId: "appt-1", documentFileObjectId: "meeting-b" },
			],
			appointments: [{ id: "appt-1", parentAppointmentId: null }],
			reviews: [review],
			reviewFiles: [
				{
					reviewRequestId: "review-1",
					fileObjectId: "review-a",
					displayName: "A.pdf",
					purposeOfNotarization: "Bank requirement",
					sha256: "hash-a",
				},
				{
					reviewRequestId: "review-1",
					fileObjectId: "review-b",
					displayName: "B.pdf",
					purposeOfNotarization: "Property transfer",
					sha256: "hash-b",
				},
			],
			appointmentDocuments: [
				{ appointmentId: "appt-1", fileObjectId: "meeting-a", displayName: "A.pdf" },
				{ appointmentId: "appt-1", fileObjectId: "meeting-b", displayName: "B.pdf" },
			],
			fileHashes: [
				{ id: "meeting-a", sha256: "hash-a" },
				{ id: "meeting-b", sha256: "hash-b" },
			],
		})

		expect(purposes.get("act-1")).toBe("Bank requirement")
		expect(purposes.get("act-2")).toBe("Property transfer")
	})

	it("uses the only purpose when the appointment has a single document", () => {
		const purposes = resolvePurposesOfNotarization({
			acts: [{ id: "act-1", appointmentId: "appt-1", documentFileObjectId: "sealed-file" }],
			appointments: [{ id: "appt-1", parentAppointmentId: null }],
			reviews: [review],
			reviewFiles: [
				{
					reviewRequestId: "review-1",
					fileObjectId: "review-file",
					displayName: "Original.pdf",
					purposeOfNotarization: "  Property transfer  ",
					sha256: "original-hash",
				},
			],
			appointmentDocuments: [
				{
					appointmentId: "appt-1",
					fileObjectId: "sealed-file",
					displayName: "Sealed.pdf",
				},
			],
			fileHashes: [{ id: "sealed-file", sha256: "sealed-hash" }],
		})

		expect(purposes.get("act-1")).toBe("Property transfer")
	})

	it("stays null when several documents cannot be matched", () => {
		const purposes = resolvePurposesOfNotarization({
			acts: [
				{ id: "act-1", appointmentId: "appt-1", documentFileObjectId: "sealed-a" },
				{ id: "act-2", appointmentId: "appt-1", documentFileObjectId: "sealed-b" },
			],
			appointments: [{ id: "appt-1", parentAppointmentId: null }],
			reviews: [review],
			reviewFiles: [
				{
					reviewRequestId: "review-1",
					fileObjectId: "review-a",
					displayName: "A.pdf",
					purposeOfNotarization: "Bank requirement",
					sha256: "hash-a",
				},
				{
					reviewRequestId: "review-1",
					fileObjectId: "review-b",
					displayName: "B.pdf",
					purposeOfNotarization: "Property transfer",
					sha256: "hash-b",
				},
			],
			appointmentDocuments: [
				{ appointmentId: "appt-1", fileObjectId: "sealed-a", displayName: "Sealed A.pdf" },
				{ appointmentId: "appt-1", fileObjectId: "sealed-b", displayName: "Sealed B.pdf" },
			],
			fileHashes: [
				{ id: "sealed-a", sha256: "sealed-a" },
				{ id: "sealed-b", sha256: "sealed-b" },
			],
		})

		expect(purposes.get("act-1")).toBeNull()
		expect(purposes.get("act-2")).toBeNull()
	})

	it("matches through the parent appointment of a split session", () => {
		const purposes = resolvePurposesOfNotarization({
			acts: [{ id: "act-1", appointmentId: "child-appt", documentFileObjectId: "meeting-file" }],
			appointments: [{ id: "child-appt", parentAppointmentId: "appt-1" }],
			reviews: [review],
			reviewFiles: [
				{
					reviewRequestId: "review-1",
					fileObjectId: "review-file",
					displayName: "Affidavit.pdf",
					purposeOfNotarization: "Bank requirement",
					sha256: "same-hash",
				},
			],
			appointmentDocuments: [],
			fileHashes: [{ id: "meeting-file", sha256: "same-hash" }],
		})

		expect(purposes.get("act-1")).toBe("Bank requirement")
	})

	it("ignores a review linked to a different appointment", () => {
		const purposes = resolvePurposesOfNotarization({
			acts: [{ id: "act-1", appointmentId: "appt-2", documentFileObjectId: "meeting-file" }],
			appointments: [{ id: "appt-2", parentAppointmentId: null }],
			reviews: [review],
			reviewFiles: [
				{
					reviewRequestId: "review-1",
					fileObjectId: "review-file",
					displayName: "Affidavit.pdf",
					purposeOfNotarization: "Bank requirement",
					sha256: "same-hash",
				},
			],
			appointmentDocuments: [
				{
					appointmentId: "appt-2",
					fileObjectId: "meeting-file",
					displayName: "Affidavit.pdf",
				},
			],
			fileHashes: [{ id: "meeting-file", sha256: "same-hash" }],
		})

		expect(purposes.get("act-1")).toBeNull()
	})
})

describe("resolvePartySigningLocations", () => {
	it("uses the client's place when the meeting file is a copy of the review file", () => {
		const locations = resolvePartySigningLocations({
			acts: [{ id: "act-1", appointmentId: "appt-1", documentFileObjectId: "meeting-file" }],
			appointments: [{ id: "appt-1", parentAppointmentId: null }],
			reviews: [review],
			reviewFiles: [
				{
					reviewRequestId: "review-1",
					fileObjectId: "review-file",
					displayName: "Affidavit.pdf",
					purposeOfNotarization: "Bank requirement",
					sha256: "same-hash",
					signedLocations: ["Quezon City", "Quezon City", "Makati"],
				},
			],
			appointmentDocuments: [],
			fileHashes: [{ id: "meeting-file", sha256: "same-hash" }],
		})

		expect(locations.get("act-1")).toEqual(["Quezon City", "Makati"])
	})
})

describe("resolvePreSignedFacts", () => {
	it("keeps the upload date and place when the meeting file is a copy", () => {
		const facts = resolvePreSignedFacts({
			acts: [{ id: "act-1", appointmentId: "appt-1", documentFileObjectId: "meeting-file" }],
			appointments: [{ id: "appt-1", parentAppointmentId: null }],
			reviews: [review],
			reviewFiles: [
				{
					reviewRequestId: "review-1",
					fileObjectId: "review-file",
					displayName: "Affidavit.pdf",
					purposeOfNotarization: "Bank requirement",
					sha256: "same-hash",
					signedFacts: [
						{ signedAt: "2026-10-21", signedLocation: "Quezon City" },
						{ signedAt: "2026-10-21", signedLocation: "Quezon City" },
						{ signedAt: "2026-10-22", signedLocation: "Makati" },
					],
				},
			],
			appointmentDocuments: [],
			fileHashes: [{ id: "meeting-file", sha256: "same-hash" }],
		})

		expect(facts.get("act-1")).toEqual([
			{ signedAt: "2026-10-21", signedLocation: "Quezon City" },
			{ signedAt: "2026-10-22", signedLocation: "Makati" },
		])
	})

	it("keeps an invited pre-signed witness date/place when the act file hash no longer matches", () => {
		const facts = resolvePreSignedFacts({
			acts: [{ id: "act-1", appointmentId: "appt-1", documentFileObjectId: "sealed-file" }],
			appointments: [{ id: "appt-1", parentAppointmentId: null }],
			reviews: [review],
			reviewFiles: [
				{
					reviewRequestId: "review-1",
					fileObjectId: "review-file",
					displayName: "Affidavit.pdf",
					purposeOfNotarization: "Bank requirement",
					sha256: "upload-hash",
					signedLocations: ["Cebu"],
					signedFacts: [
						{ signedAt: null, signedLocation: null },
						{ signedAt: "2026-10-21", signedLocation: "Cebu" },
					],
				},
			],
			appointmentDocuments: [
				{
					appointmentId: "appt-1",
					fileObjectId: "meeting-affidavit",
					displayName: "Affidavit.pdf",
				},
				{
					appointmentId: "appt-1",
					fileObjectId: "meeting-deed",
					displayName: "Deed.pdf",
				},
			],
			fileHashes: [{ id: "sealed-file", sha256: "sealed-hash" }],
		})

		expect(facts.get("act-1")).toEqual([{ signedAt: "2026-10-21", signedLocation: "Cebu" }])
	})

	it("picks the only review file that has pre-signed facts among several uploads", () => {
		const facts = resolvePreSignedFacts({
			acts: [{ id: "act-1", appointmentId: "appt-1", documentFileObjectId: "sealed-file" }],
			appointments: [{ id: "appt-1", parentAppointmentId: null }],
			reviews: [review],
			reviewFiles: [
				{
					reviewRequestId: "review-1",
					fileObjectId: "live-file",
					displayName: "Live Deed.pdf",
					purposeOfNotarization: "Live signing",
					sha256: "live-hash",
					signedLocations: [],
					signedFacts: [
						{ signedAt: null, signedLocation: null },
						{ signedAt: null, signedLocation: null },
					],
				},
				{
					reviewRequestId: "review-1",
					fileObjectId: "presigned-file",
					displayName: "Witness Affidavit.pdf",
					purposeOfNotarization: "Witness already signed",
					sha256: "presigned-hash",
					signedLocations: ["Cebu"],
					signedFacts: [
						{ signedAt: null, signedLocation: null },
						{ signedAt: "2026-10-21", signedLocation: "Cebu" },
					],
				},
			],
			appointmentDocuments: [
				{
					appointmentId: "appt-1",
					fileObjectId: "meeting-live",
					displayName: "Live Deed.pdf",
				},
				{
					appointmentId: "appt-1",
					fileObjectId: "meeting-presigned",
					displayName: "Witness Affidavit.pdf",
				},
			],
			fileHashes: [{ id: "sealed-file", sha256: "sealed-hash" }],
		})

		expect(facts.get("act-1")).toEqual([{ signedAt: "2026-10-21", signedLocation: "Cebu" }])
	})
})
