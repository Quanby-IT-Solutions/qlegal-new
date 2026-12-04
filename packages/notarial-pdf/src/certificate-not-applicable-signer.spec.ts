import { describe, expect, it } from "vitest"

import { type NotarialRenderInput } from "@repo/qsign-contracts/notarial-render"

import {
	CERTIFICATE_NOT_APPLICABLE,
	CERTIFICATE_NOT_APPLICABLE_AFFIANT,
	resolvedCertificateValues,
	signerIdentityText,
} from "./certificate-values.js"
import {
	juratSnapshotFromNotarialRenderInput,
	renderNotarialCertificate,
} from "./render-notarial-certificate.js"
import { measurePdfLines, measurePdfStyle } from "./testing/pdf-style.js"

/** 1x1 PNG. Enough for the seal embed. */
const SEAL = Uint8Array.from(
	Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
		"base64"
	)
)

function ctcInput(overrides: Partial<NotarialRenderInput> = {}): NotarialRenderInput {
	return {
		enp: {
			fullName: "Elena Cruz Santos",
			rollNumber: "88421",
			commissionNumber: "NPN-77",
			commissionValidUntil: "2028-12-31",
			ptrNumber: "PTR-1",
			ptrDate: "2026-01-15",
			ptrPlace: "Cebu City",
			ibpNumber: "IBP-1",
			ibpDate: "2026-01-15",
			ibpChapter: "Cebu",
			email: "elena@notario.example",
			businessAddress: "1 Host Street, Cebu",
			mcleComplianceNumber: "MCLE-1",
			mcleComplianceDate: "2026-01-15",
			// Not null: a null ULAS prints "N/A" in the notary block, which this spec counts.
			ulasCompliance: "ULAS-1",
			signatureImage: null,
		},
		enb: { docNo: 14, pageNo: 2, book: "11", series: "2026" },
		edst: { status: "EXEMPT" },
		affiants: [CERTIFICATE_NOT_APPLICABLE_AFFIANT],
		actType: "COPY_CERTIFICATION",
		verifyUrl: "https://verify.notario.example/act",
		qrPayload: "https://verify.notario.example/act/ENB-14",
		sealImage: SEAL,
		notarizedAt: new Date("2026-11-25T02:00:00Z"),
		ipLocation: "Cebu City",
		mode: "IEN",
		...overrides,
	}
}

const REAL_SIGNER: NotarialRenderInput["affiants"][number] = {
	fullName: "Pedro Alvarez",
	competentEvidence: {
		idType: "Driver License",
		idNumber: "DL-100",
		issuedOn: "2019-03-01",
		issuedPlace: "Cebu",
	},
}

describe("RON-235: a certificate no principal signs prints N/A in the signer table", () => {
	it("prints a bare N/A in the identity cell on every layout", () => {
		expect(signerIdentityText("N/A", "", 11)).toBe(CERTIFICATE_NOT_APPLICABLE)
		expect(signerIdentityText("N/A", "", 9)).toBe(CERTIFICATE_NOT_APPLICABLE)
		// A real ID keeps its own spelling.
		expect(signerIdentityText("Passport", "P1", 11)).toBe("Passport ID Number: P1")
	})

	it("draws one row with N/A in the three columns of the Certification of True Copy", async () => {
		const bytes = await renderNotarialCertificate(ctcInput())
		const { lines } = await measurePdfLines(bytes)
		// Raw runs: same-baseline cells merge into one "line" in measurePdfLines.
		const { runs } = await measurePdfStyle(bytes)
		const cells = runs.filter(run => run.text.trim() === CERTIFICATE_NOT_APPLICABLE)
		expect(cells).toHaveLength(3)
		// One row: the three cells share a baseline, left to right.
		const ys = cells.map(cell => cell.y)
		expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1.5)
		expect(new Set(cells.map(cell => Math.round(cell.x))).size).toBe(3)
		const text = lines.map(line => line.text).join(" ")
		expect(text).not.toContain("ID Number:")
		expect(text).not.toMatch(/Requested by/i)
		expect(text).toContain("CERTIFICATION OF TRUE COPY")
	})

	it("the seal's redraw of the signer row is the same N/A row", () => {
		const values = resolvedCertificateValues(juratSnapshotFromNotarialRenderInput(ctcInput()), {
			verifyUrl: null,
		})
		expect(values.signerRows[0]).toEqual({ name: "N/A", identity: "N/A", issuance: "N/A" })
		expect(values.signerRows.slice(1).every(row => row === null)).toBe(true)
	})

	it("a certificate with a signer still prints the real signer", async () => {
		const bytes = await renderNotarialCertificate(
			ctcInput({ actType: "JURAT", affiants: [REAL_SIGNER] })
		)
		const { runs } = await measurePdfStyle(bytes)
		const text = runs.map(run => run.text).join(" ")
		expect(text).toContain("Pedro Alvarez")
		expect(text).toContain("Driver License ID Number: DL-100")
		expect(runs.filter(run => run.text.trim() === CERTIFICATE_NOT_APPLICABLE)).toHaveLength(0)
	})
})
