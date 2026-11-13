import { CERTIFICATE_RULE_I_LAYOUT_VERSION, certificateLayout } from "@repo/notarial-pdf"

import {
	certificateLayoutVersionForNotaryField,
	notaryCertificateFieldGeometry,
} from "./qsign-notary-certificate-field"

describe("certificateLayoutVersionForNotaryField", () => {
	it("seals a field placed on the old v9 slot with that geometry", () => {
		const count = 2
		const clause = "ACKNOWLEDGMENT" as const
		const field = notaryCertificateFieldGeometry(certificateLayout(9, count, clause))
		const current = notaryCertificateFieldGeometry(
			certificateLayout(CERTIFICATE_RULE_I_LAYOUT_VERSION, count, clause)
		)

		expect(certificateLayoutVersionForNotaryField(field, count, clause)).toBe(9)
		expect(certificateLayoutVersionForNotaryField(current, count, clause)).toBe(
			CERTIFICATE_RULE_I_LAYOUT_VERSION
		)
		expect(certificateLayoutVersionForNotaryField(null, count, clause)).toBe(
			CERTIFICATE_RULE_I_LAYOUT_VERSION
		)
		expect(current.y).toBeGreaterThan(field.y)
	})
})
