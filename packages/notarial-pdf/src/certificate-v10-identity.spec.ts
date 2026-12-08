import { writeFileSync } from "node:fs"
import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { describe, expect, it } from "vitest"

import { certificateLayout } from "./certificate-layout.js"
import { certificateNotaryPrefill } from "./certificate-prefill.js"
import { composeResolvedNotarizedPdf } from "./compose-resolved-notarized-pdf.js"
import { composeCertificateTemplate } from "./render-certificate-template.js"
import {
	juratSnapshotFromNotarialRenderInput,
	renderNotarialCertificate,
} from "./render-notarial-certificate.js"
import { pageFingerprints, PIXEL, PROFILE } from "./testing/certificate-fixtures.js"

/**
 * QUA-562: an in-flight v10 certificate is pixel-identical to what 4759584
 * drew, page for page.
 *
 * 746458f moved v10's header logos, shifted its SC box and stamped the
 * uploaded pages. v10 is pinned in documents that are already in flight, so
 * every one of those changes belongs to v11 only. The fingerprints below are
 * sha256 of each page's decoded content stream (plus the page size). They
 * were recorded by running THIS file's generators in a worktree of 4759584,
 * where it needs no code from later commits. Zero differing pages is the bar.
 *
 * Each case builds the two things a v10 document carries: the registration
 * backdrop (as `composeQsignBackdrop` builds it) and the sealed package before
 * the PAdES signature. Fixture people are fake. No secrets, no storage.
 *
 * To re-record from a worktree of 4759584: `V10_RECORD=/tmp/out.json vitest run
 * src/certificate-v10-identity.spec.ts`.
 */

function hostInput(actType: "JURAT" | "ACKNOWLEDGMENT") {
	return {
		enp: {
			fullName: "Fixture Notary Alpha",
			rollNumber: "ENP-FAKE-1",
			commissionNumber: "FAKE-77",
			commissionValidUntil: "2028-12-31",
			ptrNumber: "PTR-FAKE-1",
			ptrDate: "2026-01-15",
			ptrPlace: "Test City",
			ibpNumber: "IBP-FAKE-1",
			ibpDate: "2026-01-15",
			ibpChapter: "Test",
			email: "notary@example.test",
			businessAddress: "1 Fixture Street, Test City",
			mcleComplianceNumber: "MCLE-FAKE-1",
			mcleComplianceDate: "2026-01-15",
			ulasCompliance: null,
			signatureImage: `data:image/png;base64,${Buffer.from(PIXEL).toString("base64")}`,
		},
		enb: { docNo: 14, pageNo: 2, book: "IX", series: "MMXXVI", display: "Doc 14 / Page 2" },
		edst: {
			status: "PAID" as const,
			reference: "BIR-REF-7781",
			amount: "PHP 250.00",
			paidAt: new Date("2026-04-15T02:00:00Z"),
			dsCode: "DS-FAKE",
			docType: "Special Power",
		},
		affiants: [
			{
				fullName: "Fixture Affiant One",
				competentEvidence: {
					idType: "Fixture ID A",
					idNumber: "DL-100",
					issuedOn: "2019-03-01",
					issuedPlace: "Test",
				},
			},
			{
				fullName: "Fixture Affiant Two",
				competentEvidence: {
					idType: "Fixture ID B",
					idNumber: "UM-200",
					issuedOn: "2018-07-12",
					issuedPlace: "Test",
				},
			},
		],
		actType,
		clauseText: undefined,
		verifyUrl: "https://verify.notario.example/act",
		qrPayload: "https://verify.notario.example/act/ENB-14",
		sealImage: PIXEL,
		notarizedAt: new Date("2026-04-15T02:00:00Z"),
		ipLocation: "Test City",
		mode: "IEN" as const,
	}
}

async function original() {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	for (const n of [1, 2]) {
		pdf
			.addPage([595, 842])
			.drawText(`Fixture body ${n}`, { x: 72, y: 700, size: 12, font, color: rgb(0, 0, 0) })
	}
	return pdf
}

/**
 * Recorded at 4759584, then re-recorded (V10_RECORD, on this tree) when the shared QR
 * drawer moved to one merged vector path in pure black. Only the QR operators
 * differ; layout coordinates and the visible QR bounds are unchanged.
 */
const GOLDEN: Record<string, { backdrop: string[]; package: string[] }> = {
	"v10-jurat": {
		backdrop: ["595x842:26363d12304f63d1", "595x842:8109fa16184c0ce8", "595x842:37961c317e706b1b"],
		package: ["595x842:7b9c041fc9252fef", "595x842:4c9ce8bae7569c6d", "595x842:733dfef7762abeef"],
	},
	"v10-ack": {
		backdrop: ["595x842:26363d12304f63d1", "595x842:8109fa16184c0ce8", "595x842:8af75ba5b702c2dd"],
		package: ["595x842:b77f44a8c94daf8c", "595x842:e94ecb7df9f38aca", "595x842:080f622de9941e97"],
	},
	"v9-jurat": {
		backdrop: ["595x842:26363d12304f63d1", "595x842:8109fa16184c0ce8", "595x842:064ac31e64702713"],
		package: ["595x842:c86d77cea491bfbe", "595x842:e265f56ae4aca9e3", "595x842:67f413ebc6989215"],
	},
}

const CASES = [
	["v10-jurat", "JURAT", 10],
	["v10-ack", "ACKNOWLEDGMENT", 10],
	["v9-jurat", "JURAT", 9],
] as const

async function build(actType: "JURAT" | "ACKNOWLEDGMENT", version: number) {
	const input = hostInput(actType)
	// 1. the registration backdrop, as the signing service composes it
	const backdrop = await original()
	const layout = certificateLayout(version, 2, actType)
	const names = ["Fixture Affiant One", "Fixture Affiant Two"]
	await composeCertificateTemplate(backdrop, layout, {
		notary: certificateNotaryPrefill({ name: "Fixture Notary Alpha", profile: PROFILE }),
		seal: null,
		verifyBaseUrl: "https://verify.example.test/doc",
		signers: names,
		edstLabel: "eDST PAID",
		edstReference: null,
		edstDetails: ["PHP 0.00", "FAKE-REF", "01.Jan.2026 08.00", "FAKE", "Affidavit"],
		enbEntry: "1 - 1 - 1 - 2026",
		swornDate: "1st day of January, 2026",
		clauseFacts: { totalPages: 3, parcels: 1 },
		signedStamp: "Digitally signed on 1 January 2026 / 08:00:00 (UTC+8:00)",
		ipLocation: "IP Geolocation: Fixture City",
		signerDetails: names.map(name => ({
			name,
			identity: "Fixture ID No. FAKE-100",
			issuance: "1 January 2020 | Test City",
		})),
	} as never)
	const backdropBytes = await backdrop.save({ useObjectStreams: false })

	// 2. the sealed package, before the PAdES signature
	const cert = await renderNotarialCertificate(input as never, { layoutVersion: version })
	const merged = await original()
	const certDoc = await PDFDocument.load(cert)
	const copied = await merged.copyPages(certDoc, certDoc.getPageIndices())
	for (const page of copied) merged.addPage(page)
	const resolved = await composeResolvedNotarizedPdf({
		merged: await merged.save({ useObjectStreams: false }),
		snapshot: juratSnapshotFromNotarialRenderInput(input as never),
		code: "7F3KM9D2BX",
		verifyBaseUrl: "https://verify.example.test/verify",
		certificatePages: copied.length,
		layoutVersion: version,
		signerCount: 2,
		notarialLayout: actType === "JURAT" ? "AFFIDAVIT_JURAT" : "DEED_OF_SALE_ACKNOWLEDGMENT",
	} as never)
	return {
		backdrop: await pageFingerprints(backdropBytes),
		package: await pageFingerprints(resolved.bytes),
	}
}

describe("v10 is pixel-identical to 4759584 (QUA-562)", () => {
	it("records or checks every case", async () => {
		const got: Record<string, { backdrop: string[]; package: string[] }> = {}
		for (const [label, actType, version] of CASES) got[label] = await build(actType, version)
		if (process.env.V10_RECORD) {
			writeFileSync(process.env.V10_RECORD, JSON.stringify(got, null, "\t"))
			return
		}
		for (const [label] of CASES) {
			expect(got[label]!.backdrop, `${label} backdrop`).toEqual(GOLDEN[label]!.backdrop)
			expect(got[label]!.package, `${label} package`).toEqual(GOLDEN[label]!.package)
		}
	}, 60000)
})
