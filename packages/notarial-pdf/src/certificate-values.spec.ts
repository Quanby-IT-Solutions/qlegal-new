import { CERTIFICATE_DETAIL_LABELS, certificateLayout } from "./certificate-layout.js"
import {
	certificateDetailValues,
	certificateNotarialRegistryId,
	formatCertificateEnb,
	resolvedCertificateValues,
} from "./certificate-values.js"
import { type JuratSnapshot } from "./render-jurat.js"
import { type RenderedAffiant, type RenderedNotary } from "./render-model.js"

const NOTARY: RenderedNotary = {
	name: "Simon Notary",
	rollNumber: "29395",
	commissionNumber: "0771-25",
	commissionValidUntil: "2099-12-31",
	ptrNumber: "6034312",
	ptrDate: "2024-01-15",
	ptrPlace: "Legazpi City",
	ibpNumber: "583375",
	ibpDate: "2024-06-01",
	ibpChapter: "Albay",
	enpEmail: "simon@example.com",
	businessAddress: "123 Rizal Street, Legazpi City",
	mcleComplianceNumber: "VIII-0012345",
	mcleComplianceDate: "2024-10-22",
	ulasCompliance: null,
	defaultMode: "REN",
	sealImagePath: "seals/simon.png",
	signatureDataUrl: "data:image/png;base64,AAA",
}

function affiant(index: number): RenderedAffiant {
	return {
		name: `Affiant ${index}`,
		idType: "Passport",
		idNumber: `P100${index}`,
		idIssuedOn: "2020-01-15",
		idIssuedPlace: "Manila",
	}
}

function snapshot(signers: RenderedAffiant[]): JuratSnapshot {
	return {
		notary: NOTARY,
		signers,
		notarizedAt: new Date("2026-11-04T08:30:00.000Z"),
		ipLocation: "Legazpi City, PH",
		mode: "REN",
		edstStatus: "PAID",
		edstReference: "DST-100",
		enb: { docNo: 1, pageNo: 1, month: 11, seriesYear: 2026 },
		verifyUrl: "",
		sealImage: new Uint8Array(),
	}
}

/**
 * WHAT the overlay paints, as opposed to where.
 *
 * `resolveCertificatePage` owns the rectangles and the white-outs, and its own
 * spec pins those. This file is about the strings: that the NOTARY DETAILS
 * values line up with the labels composed into the page, and that the identity
 * table's reserved rows are filled in order.
 */
describe("certificateDetailValues", () => {
	it("produces exactly one value per composed label, in the same order", () => {
		// Order is the whole contract between the template's labels and the
		// overlay's values. A mismatch would print the PTR number against the
		// IBP label on a sealed certificate, which no later correction reaches.
		const values = certificateDetailValues(snapshot([]))

		expect(values).toHaveLength(CERTIFICATE_DETAIL_LABELS.length)
		expect(values[CERTIFICATE_DETAIL_LABELS.indexOf("Notarial Commission No.")]).toBe("0771-25")
		expect(values[CERTIFICATE_DETAIL_LABELS.indexOf("PTR No.")]).toContain("6034312")
		expect(values[CERTIFICATE_DETAIL_LABELS.indexOf("IBP Membership No.")]).toContain("583375")
		expect(values[CERTIFICATE_DETAIL_LABELS.indexOf("Mode of Notarization")]).toBe(
			"REN (Remote Electronic Notarization)"
		)
	})

	it("prints N/A for an unrecorded ULAS compliance rather than an empty cell", () => {
		const values = certificateDetailValues(snapshot([]))
		expect(values[CERTIFICATE_DETAIL_LABELS.indexOf("ULAS Compliance")]).toBe("N/A")
	})
})

describe("formatCertificateEnb", () => {
	it("is the same spelling the appended certificate prints", () => {
		expect(formatCertificateEnb({ docNo: 1, pageNo: 1, month: 11, seriesYear: 2026 })).toBe(
			"1 - 1 - 11 - 2026"
		)
	})
})

describe("certificateNotarialRegistryId", () => {
	it("keeps a live NRID and drops the paired NRN", () => {
		expect(certificateNotarialRegistryId("NRID-2026-0042|NRN-9")).toBe("NRID-2026-0042")
		expect(certificateNotarialRegistryId("  NRID-2026-0042  ")).toBe("NRID-2026-0042")
	})

	it("omits a stub, a blank, and a placeholder", () => {
		for (const value of [
			"NRID-STUB-15|NRN-STUB",
			"nrid-stub-15",
			"pending",
			"Pending SC sync",
			"—",
			"N/A",
			"",
			null,
			undefined,
		]) {
			expect(certificateNotarialRegistryId(value)).toBe("")
		}
	})
})

describe("resolvedCertificateValues", () => {
	const capacity = certificateLayout().signerCapacity

	it("fills the reserved rows in order and leaves the rest null", () => {
		const values = resolvedCertificateValues(snapshot([affiant(1), affiant(2)]), {
			verifyUrl: "https://host/verify/QS-AAAAA-11111",
		})

		// One entry per RESERVED row, not per signer: the overlay erases every
		// row whether or not it has a signer, so an unused one comes out blank
		// instead of still advertising "provided at signing".
		expect(values.signerRows).toHaveLength(capacity)
		expect(values.signerRows[0]).toEqual({
			name: "Affiant 1",
			identity: "Passport No. P1001",
			issuance: "15 January 2020 | Manila",
		})
		expect(values.signerRows.slice(2)).toEqual(Array.from({ length: capacity - 2 }, () => null))
	})

	it("drops affiants past the capacity rather than overprinting the notary block", () => {
		const tooMany = Array.from({ length: capacity + 2 }, (_unused, index) => affiant(index))
		const values = resolvedCertificateValues(snapshot(tooMany), { verifyUrl: null })

		// `createPlaceholderRecipient` refuses a signer past the cap, so this
		// snapshot should not exist. If one does, a name printed over the
		// commission details would be wrong AND illegible; a name missing from
		// the table is wrong and visibly so.
		expect(values.signerRows).toHaveLength(capacity)
		expect(values.signerRows.every(row => row !== null)).toBe(true)
	})

	it("carries a null verification URL through, for the degrade path", () => {
		// Stamping failed and there is no code to point at. The QR boxes are
		// still erased; nothing is drawn into them. A code that resolved to
		// nothing would be worse than no code.
		expect(resolvedCertificateValues(snapshot([]), { verifyUrl: null }).verifyUrl).toBeNull()
	})

	it("names the geolocation as unavailable rather than leaving the line blank", () => {
		const values = resolvedCertificateValues(
			{ ...snapshot([]), ipLocation: null },
			{ verifyUrl: null }
		)
		expect(values.ipLocation).toBe("IP Geolocation: Not available")
	})
})
