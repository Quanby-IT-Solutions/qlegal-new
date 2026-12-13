import { describe, expect, it } from "vitest"

import {
	availableDocumentCategories,
	availableDocumentQuoteWindowOpen,
	availableDocumentUploadedAt,
	countAvailableDocumentCategories,
	isEnpAvailableDocumentsRole,
	isUnclaimedOpenPoolRequest,
	matchesAvailableDocumentCategory,
	toAvailableDocumentRows,
	type AvailableDocumentSourceRequest,
} from "./available-documents.js"

const NOW = Date.parse("2026-10-31T08:00:00.000Z")

function request(
	overrides: Partial<AvailableDocumentSourceRequest> = {}
): AvailableDocumentSourceRequest {
	return {
		id: "review-1",
		clientId: "client-1",
		clientName: "Maya Cruz",
		enpId: null,
		status: "open",
		title: "Deed of sale",
		createdAt: "2026-10-31T07:00:00.000Z",
		offersOpenUntil: null,
		files: [
			{
				documentKey: "file-1",
				displayName: "deed.pdf",
				phDocumentType: "deed",
				createdAt: "2026-10-31T07:05:00.000Z",
			},
		],
		...overrides,
	}
}

describe("available documents role", () => {
	it("allows only ENPs", () => {
		expect(isEnpAvailableDocumentsRole("enp")).toBe(true)
		for (const role of ["client", "admin", "super_admin", "secretary", "sub_org_admin", null]) {
			expect(isEnpAvailableDocumentsRole(role)).toBe(false)
		}
	})
})

describe("toAvailableDocumentRows", () => {
	it("places a Deed upload under Deed with its name and upload time", () => {
		const [row] = toAvailableDocumentRows([request()], "enp-1", NOW)
		expect(row).toMatchObject({
			reviewRequestId: "review-1",
			offersOpenUntil: null,
			clientId: "client-1",
			documents: [
				{
					documentKey: "file-1",
					documentName: "deed.pdf",
					category: "deed",
					otherName: null,
					uploadedAt: "2026-10-31T07:05:00.000Z",
				},
			],
		})
		expect(row).not.toHaveProperty("fileObjectId")
		expect(row?.documents[0]).not.toHaveProperty("fileObjectId")
	})

	it("keeps multiple files from one upload on a single row", () => {
		const [row] = toAvailableDocumentRows(
			[
				request({
					files: [
						{
							documentKey: "aff",
							displayName: "affidavit.pdf",
							phDocumentType: "affidavit",
							createdAt: "2026-10-31T07:05:00.000Z",
						},
						{
							documentKey: "poa",
							displayName: "notarials-spa.pdf",
							phDocumentType: "power_of_attorney",
							createdAt: "2026-10-31T07:05:00.000Z",
						},
					],
				}),
			],
			"enp-1",
			NOW
		)
		expect(row?.reviewRequestId).toBe("review-1")
		expect(row?.documents).toHaveLength(2)
		expect(row?.documents.map(document => document.category)).toEqual([
			"affidavit",
			"power_of_attorney",
		])
		expect(availableDocumentCategories(row!)).toEqual(["affidavit", "power_of_attorney"])
		expect(availableDocumentUploadedAt(row!)).toBe("2026-10-31T07:05:00.000Z")
	})

	it("shows Other with the client's free-text name", () => {
		const [row] = toAvailableDocumentRows(
			[
				request({
					files: [
						{
							documentKey: "file-2",
							displayName: "clearance.pdf",
							phDocumentType: "other",
							documentTypeOther: "Barangay clearance",
						},
					],
				}),
			],
			"enp-1",
			NOW
		)
		expect(row?.documents[0]?.category).toBe("other")
		expect(row?.documents[0]?.otherName).toBe("Barangay clearance")
		expect(row?.documents[0]?.documentName).toBe("clearance.pdf")
	})

	it("groups a null legacy type under Other and keeps its original name", () => {
		const [row] = toAvailableDocumentRows(
			[
				request({
					files: [
						{
							documentKey: "legacy",
							displayName: "scan.pdf",
							phDocumentType: null,
							documentType: "Barangay clearance",
						},
					],
				}),
			],
			"enp-1",
			NOW
		)
		expect(row?.documents[0]?.category).toBe("other")
		expect(row?.documents[0]?.otherName).toBe("Barangay clearance")
	})

	it("drops a request once it is claimed", () => {
		expect(
			toAvailableDocumentRows([request({ status: "pending", enpId: "enp-9" })], "enp-1", NOW)
		).toEqual([])
		expect(isUnclaimedOpenPoolRequest({ status: "pending", enpId: "enp-9" })).toBe(false)
	})

	it("drops a request once its quote window has expired", () => {
		const expired = "2026-10-31T07:59:00.000Z"
		expect(availableDocumentQuoteWindowOpen(expired, NOW)).toBe(false)
		expect(toAvailableDocumentRows([request({ offersOpenUntil: expired })], "enp-1", NOW)).toEqual(
			[]
		)
	})

	it("keeps a request with no quote timer, which is the current open-pool flow", () => {
		expect(availableDocumentQuoteWindowOpen(null, NOW)).toBe(true)
		expect(
			toAvailableDocumentRows([request({ offersOpenUntil: null })], "enp-1", NOW)
		).toHaveLength(1)
	})

	it("drops a request once it is older than the 24-hour open-pool retention window", () => {
		expect(
			toAvailableDocumentRows([request({ createdAt: "2026-10-30T07:59:00.000Z" })], "enp-1", NOW)
		).toEqual([])
	})

	it("keeps a request that is still inside the 24-hour retention window", () => {
		expect(
			toAvailableDocumentRows([request({ createdAt: "2026-10-30T08:01:00.000Z" })], "enp-1", NOW)
		).toHaveLength(1)
	})

	it("drops a request once every client-proposed meeting time has passed", () => {
		expect(
			toAvailableDocumentRows(
				[
					request({
						createdAt: "2026-10-31T06:00:00.000Z",
						proposedSlots: ["2026-10-31T07:00:00.000Z"],
					}),
				],
				"enp-1",
				NOW
			)
		).toEqual([])
	})

	it("does not treat shaped sessionSignerSlots fallbacks (createdAt) as a past schedule", () => {
		expect(
			toAvailableDocumentRows(
				[
					request({
						createdAt: "2026-10-31T07:00:00.000Z",
						proposedSlots: [],
						sessionSignerSlots: [
							{ role: "enp", scheduledAt: "2026-10-31T07:00:00.000Z" },
							{ role: "principal", scheduledAt: "2026-10-31T07:00:00.000Z" },
						],
					}),
				],
				"enp-1",
				NOW
			)
		).toHaveLength(1)
	})

	it("hides the viewer's own uploads and does not copy storage ids", () => {
		const rows = toAvailableDocumentRows(
			[request({ clientId: "enp-1", files: [{ documentKey: "file-object-secret" }] })],
			"enp-1",
			NOW
		)
		expect(rows).toEqual([])
	})
})

describe("available document category filter", () => {
	it("counts each category and filters to that category", () => {
		const rows = toAvailableDocumentRows(
			[
				request(),
				request({
					id: "review-2",
					files: [
						{
							documentKey: "aff",
							displayName: "affidavit.pdf",
							phDocumentType: "affidavit",
						},
					],
				}),
				request({
					id: "review-3",
					files: [
						{
							documentKey: "other",
							displayName: "clearance.pdf",
							phDocumentType: "other",
							documentTypeOther: "Barangay clearance",
						},
					],
				}),
			],
			"enp-1",
			NOW
		)
		const counts = countAvailableDocumentCategories(rows)
		expect(counts.all).toBe(3)
		expect(counts.deed).toBe(1)
		expect(counts.affidavit).toBe(1)
		expect(counts.other).toBe(1)
		expect(counts.notarial_will).toBe(0)

		const deeds = rows.filter(row => matchesAvailableDocumentCategory(row, "deed"))
		expect(deeds).toHaveLength(counts.deed)
		expect(deeds.every(row => row.documents.some(document => document.category === "deed"))).toBe(
			true
		)
	})

	it("counts a multi-type upload once in All and once per matching category", () => {
		const rows = toAvailableDocumentRows(
			[
				request({
					files: [
						{
							documentKey: "aff",
							displayName: "affidavit.pdf",
							phDocumentType: "affidavit",
						},
						{
							documentKey: "poa",
							displayName: "poa.pdf",
							phDocumentType: "power_of_attorney",
						},
					],
				}),
			],
			"enp-1",
			NOW
		)
		const counts = countAvailableDocumentCategories(rows)
		expect(counts.all).toBe(1)
		expect(counts.affidavit).toBe(1)
		expect(counts.power_of_attorney).toBe(1)
		expect(matchesAvailableDocumentCategory(rows[0]!, "affidavit")).toBe(true)
		expect(matchesAvailableDocumentCategory(rows[0]!, "power_of_attorney")).toBe(true)
		expect(matchesAvailableDocumentCategory(rows[0]!, "deed")).toBe(false)
	})
})
