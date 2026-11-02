import { describe, expect, it } from "vitest"

import {
	availableDocumentQuoteWindowOpen,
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
			documentName: "deed.pdf",
			category: "deed",
			otherName: null,
			uploadedAt: "2026-10-31T07:05:00.000Z",
			offersOpenUntil: null,
			clientId: "client-1",
		})
		expect(row).not.toHaveProperty("fileObjectId")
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
		expect(row?.category).toBe("other")
		expect(row?.otherName).toBe("Barangay clearance")
		expect(row?.documentName).toBe("clearance.pdf")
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
		expect(row?.category).toBe("other")
		expect(row?.otherName).toBe("Barangay clearance")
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
		expect(deeds.every(row => row.category === "deed")).toBe(true)
	})
})
