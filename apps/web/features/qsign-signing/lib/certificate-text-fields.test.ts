import { describe, expect, it } from "vitest"

import type { DocumentField } from "@repo/signing-ui"

import {
	certificateTextFieldsPlotted,
	certificateTextFieldsReminder,
} from "./certificate-text-fields"

const field = (
	type: DocumentField["type"],
	recipientId: string,
	pageNumber: number,
	purpose: DocumentField["purpose"] = null
): DocumentField => ({
	id: `${type}-${recipientId}-${pageNumber}`,
	type,
	label: type,
	required: true,
	options: [],
	position: { x: 10, y: 10, pageNumber },
	size: { width: 80, height: 18 },
	recipientId,
	purpose,
})

describe("Contract Affecting Land certificate text fields", () => {
	const notary = new Set(["enp"])

	it("counts only the ENP's text fields on the certificate pages", () => {
		const fields = [
			field("TEXT", "enp", 3),
			field("TEXT", "enp", 3),
			field("TEXT", "enp", 2), // a content page
			field("TEXT", "client", 3), // a party's field
			field("SIGNATURE", "enp", 3, "notary_certificate_signature"),
			field("SIGNATURE", "client", 3),
		]
		expect(certificateTextFieldsPlotted(fields, notary, 2)).toBe(2)
		expect(certificateTextFieldsPlotted(fields.slice(1), notary, 2)).toBe(1)
	})

	it("reminds until every blank has its field, and never for other documents", () => {
		expect(certificateTextFieldsReminder(4, 0)).toMatch(
			/needs 4 text fields for the ENP.*placed for you/
		)
		expect(certificateTextFieldsReminder(4, 3)).not.toBeNull()
		expect(certificateTextFieldsReminder(4, 4)).toBeNull()
		expect(certificateTextFieldsReminder(0, 0)).toBeNull()
	})
})
