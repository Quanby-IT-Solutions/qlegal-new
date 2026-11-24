import { describe, expect, it } from "vitest"

import {
	availableDocumentChatLabel,
	availableDocumentsHref,
	availableDocumentTypeLabel,
	availableDocumentTypesTitle,
	enpShouldLeaveOpenPoolDetail,
} from "./available-documents-route"

describe("available documents routes", () => {
	it("builds the list path and a review deep link", () => {
		expect(availableDocumentsHref()).toBe("/available-documents")
		expect(availableDocumentsHref("review 1")).toBe("/available-documents?review=review%201")
	})

	it("redirects only an ENP looking at an unclaimed open-pool upload", () => {
		expect(enpShouldLeaveOpenPoolDetail({ status: "open", enpId: null })).toBe(true)
		expect(enpShouldLeaveOpenPoolDetail({ status: "open", enpId: "enp-1" })).toBe(false)
		expect(enpShouldLeaveOpenPoolDetail({ status: "pending", enpId: null })).toBe(false)
		expect(enpShouldLeaveOpenPoolDetail(null)).toBe(false)
	})

	it("shows Other with the client's free-text name", () => {
		expect(availableDocumentTypeLabel({ category: "other", otherName: "Barangay clearance" })).toBe(
			"Other · Barangay clearance"
		)
		expect(availableDocumentTypeLabel({ category: "deed", otherName: null })).toBe("Deed")
	})

	it("joins type labels and chat labels for multi-file uploads", () => {
		expect(
			availableDocumentTypesTitle([
				{ category: "affidavit", otherName: null },
				{ category: "power_of_attorney", otherName: null },
			])
		).toBe("Affidavit, Power of Attorney")
		expect(availableDocumentChatLabel([{ documentName: "deed.pdf" }])).toBe("deed.pdf")
		expect(
			availableDocumentChatLabel([{ documentName: "a.pdf" }, { documentName: "b.pdf" }])
		).toBe("2 documents")
	})
})
