import {
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	certificateLayout,
} from "@repo/notarial-pdf"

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

	it("gives a NEW jurat v11 and an in-flight v10 or v9 jurat the version it was placed on", () => {
		const clause = "JURAT" as const
		for (const count of [1, 2, 3, 4, 5, 6]) {
			const slot = (version: number) =>
				notaryCertificateFieldGeometry(certificateLayout(version, count, clause))

			// No field yet: a new document, so the current version.
			expect(certificateLayoutVersionForNotaryField(null, count, clause)).toBe(
				CERTIFICATE_REFERENCE_LAYOUT_VERSION
			)
			// A field the editor stored on a v11 page.
			expect(certificateLayoutVersionForNotaryField(slot(11), count, clause)).toBe(11)
			// A field stored before v11 shipped is pinned to the page it was placed on.
			expect(certificateLayoutVersionForNotaryField(slot(10), count, clause)).toBe(10)
			expect(certificateLayoutVersionForNotaryField(slot(9), count, clause)).toBe(9)
		}
	})

	it("composes every act other than a jurat at v10, and never matches v11 for them", () => {
		for (const clause of ["ACKNOWLEDGMENT", "OATH_AFFIRMATION", "SIGNATURE_WITNESSING"] as const) {
			expect(certificateLayoutVersionForNotaryField(null, 2, clause)).toBe(
				CERTIFICATE_RULE_I_LAYOUT_VERSION
			)
			const field = notaryCertificateFieldGeometry(
				certificateLayout(CERTIFICATE_RULE_I_LAYOUT_VERSION, 2, clause)
			)
			expect(certificateLayoutVersionForNotaryField(field, 2, clause)).toBe(
				CERTIFICATE_RULE_I_LAYOUT_VERSION
			)
		}
	})

	it("keeps the v10 and v11 notary slots apart for every signer count", () => {
		for (const count of [1, 2, 3, 4, 5, 6]) {
			const v10 = notaryCertificateFieldGeometry(certificateLayout(10, count, "JURAT"))
			const v11 = notaryCertificateFieldGeometry(certificateLayout(11, count, "JURAT"))
			const apart =
				Math.abs(v10.x - v11.x) > 0.6 ||
				Math.abs(v10.y - v11.y) > 0.6 ||
				Math.abs(v10.width - v11.width) > 0.6 ||
				Math.abs(v10.height - v11.height) > 0.6
			expect(apart).toBe(true)
		}
	})
})
