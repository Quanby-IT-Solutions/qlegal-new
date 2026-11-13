import {
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	certificateLayout,
} from "@repo/notarial-pdf"

import {
	certificateLayoutVersionForNotaryField,
	notaryCertificateFieldGeometry,
} from "./qsign-notary-certificate-field"

const CLAUSES = [
	"JURAT",
	"ACKNOWLEDGMENT",
	"ACKNOWLEDGMENT_LAND",
	"OATH_AFFIRMATION",
	"SIGNATURE_WITNESSING",
	"COPY_CERTIFICATION",
] as const
const COUNTS = [1, 2, 3, 4, 5, 6]
const VERSIONS = [9, 10, 11]
const TOL = 0.6

describe("certificateLayoutVersionForNotaryField", () => {
	it("gives a NEW document of any act v11", () => {
		for (const clause of CLAUSES) {
			for (const count of COUNTS) {
				expect(certificateLayoutVersionForNotaryField(null, count, clause)).toBe(
					CERTIFICATE_REFERENCE_LAYOUT_VERSION
				)
			}
		}
	})

	it("pins an in-flight document of any act to the version its stored field was placed on", () => {
		const wrong: string[] = []
		for (const clause of CLAUSES) {
			for (const count of COUNTS) {
				for (const version of VERSIONS) {
					const field = notaryCertificateFieldGeometry(certificateLayout(version, count, clause))
					const got = certificateLayoutVersionForNotaryField(field, count, clause)
					if (got !== version)
						wrong.push(`${clause} x${count} placed on v${version} read as v${got}`)
				}
			}
		}
		expect(wrong).toEqual([])
	})

	it("falls back to the current version for a field that matches nothing", () => {
		for (const clause of CLAUSES) {
			expect(
				certificateLayoutVersionForNotaryField({ x: 1, y: 2, width: 3, height: 4 }, 2, clause)
			).toBe(CERTIFICATE_REFERENCE_LAYOUT_VERSION)
		}
	})

	it("keeps v9, v10 and v11 notary slots apart for every act and signer count (collision analysis)", () => {
		const apart = (a: ReturnType<typeof notaryCertificateFieldGeometry>, b: typeof a) =>
			Math.abs(a.x - b.x) > TOL ||
			Math.abs(a.y - b.y) > TOL ||
			Math.abs(a.width - b.width) > TOL ||
			Math.abs(a.height - b.height) > TOL
		const collisions: string[] = []
		for (const clause of CLAUSES) {
			for (const count of COUNTS) {
				const slot = (version: number) =>
					notaryCertificateFieldGeometry(certificateLayout(version, count, clause))
				const v9 = slot(9)
				const v10 = slot(10)
				const v11 = slot(11)
				if (!apart(v9, v10)) collisions.push(`${clause} x${count}: v9 vs v10`)
				if (!apart(v9, v11)) collisions.push(`${clause} x${count}: v9 vs v11`)
				if (!apart(v10, v11)) collisions.push(`${clause} x${count}: v10 vs v11`)
				// v11's ink slot is the reference's 90 wide; v9 and v10 are the wide Rule I slot.
				expect(v11.width).toBeCloseTo(90, 6)
				expect(v10.width).toBeGreaterThan(150)
			}
		}
		expect(collisions).toEqual([])
		expect(CERTIFICATE_RULE_I_LAYOUT_VERSION).toBe(10)
	})
})
