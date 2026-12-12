import { describe, expect, it } from "vitest"

import { brand } from "@/core/brand/brand"

import {
	brandInitials,
	parseDocumentReadyNotice,
	QUANBY_LEGAL_SENDER_INITIALS,
} from "./quanby-legal-messages"

describe("system sender initials", () => {
	it("come from the brand short name", () => {
		expect(brandInitials("Quanby Legal")).toBe("QL")
		expect(brandInitials("Notario.PH")).toBe("NP")
		expect(QUANBY_LEGAL_SENDER_INITIALS).toBe(brandInitials(brand.shortName))
	})
})

describe("parseDocumentReadyNotice", () => {
	it("parses the document-ready format without a password", () => {
		expect(
			parseDocumentReadyNotice(
				"Notarized document ready\nAffidavit of Loss\nSigning: Live signing\nSign in to Quanby Legal and open Signed to view or download it."
			)
		).toEqual({
			documentName: "Affidavit of Loss",
			metaLines: [
				"Signing: Live signing",
				"Sign in to Quanby Legal and open Signed to view or download it.",
			],
		})
	})

	it("strips the password from legacy notices", () => {
		expect(
			parseDocumentReadyNotice(
				"Affidavit of Loss\nDocument password: secret-pass\nNotarization mode: IEN (In-Person Electronic Notarization)"
			)
		).toEqual({
			documentName: "Affidavit of Loss",
			metaLines: ["Notarization mode: IEN (In-Person Electronic Notarization)"],
		})
	})
})
