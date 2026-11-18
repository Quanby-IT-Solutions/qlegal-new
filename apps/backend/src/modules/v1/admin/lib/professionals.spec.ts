import {
	commissionValidity,
	credentialCompleteness,
	documentResponseHeaders,
	looksLikeCredentialNumber,
	normaliseCredentialNumber,
	professionalRole,
	safeDocumentFileName,
} from "./professionals"

describe("professionals classification (T-008 §3.5)", () => {
	it("ENP only with an approved certificate; pending/rejected are applicants; others lawyers", () => {
		expect(professionalRole("approved")).toBe("enp")
		expect(professionalRole("pending")).toBe("applicant")
		expect(professionalRole("rejected")).toBe("applicant")
		expect(professionalRole("revoked")).toBe("lawyer")
		expect(professionalRole("none")).toBe("lawyer")
	})

	it("computes validity in Asia/Manila with a 30-day window", () => {
		const now = new Date("2026-11-17T04:00:00Z") // 12:00 PHT
		expect(commissionValidity(null, now)).toEqual({ validity: "none", daysLeft: null })
		expect(commissionValidity("2026-11-17", now)).toEqual({ validity: "expiring", daysLeft: 0 })
		expect(commissionValidity("2026-11-16", now).validity).toBe("expired")
		expect(commissionValidity("2026-12-17", now)).toEqual({ validity: "expiring", daysLeft: 30 })
		expect(commissionValidity("2026-12-18", now)).toEqual({ validity: "ok", daysLeft: 31 })
	})

	it("counts six credentials", () => {
		expect(
			credentialCompleteness({
				rollNo: "12345",
				npnCommissionNo: null,
				ptrNo: " ",
				ibpNo: "IBP-1",
				mcleNo: null,
				mcleStatus: "newly_admitted",
				ulasCompliance: null,
			})
		).toEqual({ present: 3, total: 6, missing: ["NPN", "PTR", "ULAS"] })
	})

	it("treats number-like search as an exact credential match", () => {
		expect(looksLikeCredentialNumber("12345")).toBe(true)
		expect(looksLikeCredentialNumber("NPN-2025-001")).toBe(true)
		expect(looksLikeCredentialNumber("reyes")).toBe(false)
		expect(normaliseCredentialNumber("NPN-2025 001")).toBe("npn2025001")
	})

	it("builds safe file names from the slot and MIME only", () => {
		expect(safeDocumentFileName("ibp_card", 0, "application/pdf")).toBe("IBP-card.pdf")
		expect(safeDocumentFileName("commission_records", 1, "image/jpeg")).toBe(
			"Commission-record-2.jpg"
		)
		expect(safeDocumentFileName("application_documents", 0, "x/unknown", "good_moral")).toBe(
			"Application-document-good-moral"
		)
	})
})

describe("documentResponseHeaders (T-008 review)", () => {
	it("serves safe types inline with their own type when asked", () => {
		expect(
			documentResponseHeaders({
				mime: "application/pdf",
				fileName: "Doc.pdf",
				disposition: "inline",
			})
		).toEqual({
			responseContentType: "application/pdf",
			responseContentDisposition: 'inline; filename="Doc.pdf"',
		})
		expect(
			documentResponseHeaders({ mime: "IMAGE/PNG", fileName: "a.png", disposition: "attachment" })
		).toEqual({
			responseContentType: "image/png",
			responseContentDisposition: 'attachment; filename="a.png"',
		})
	})

	it.each(["text/html", "image/svg+xml", "application/xhtml+xml", "text/xml", "", null])(
		"forces %s to a neutral download",
		mime => {
			expect(documentResponseHeaders({ mime, fileName: "x", disposition: "inline" })).toEqual({
				responseContentType: "application/octet-stream",
				responseContentDisposition: 'attachment; filename="x"',
			})
		}
	)

	it("keeps quotes and non-ASCII out of the header", () => {
		expect(
			documentResponseHeaders({ mime: "image/png", fileName: 'a"b\\é.png', disposition: "inline" })
				.responseContentDisposition
		).toBe('inline; filename="a_b__.png"')
	})
})
