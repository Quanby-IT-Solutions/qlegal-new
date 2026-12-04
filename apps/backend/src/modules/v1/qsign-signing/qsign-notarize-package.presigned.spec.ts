import { createHash, randomBytes } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PDFArray, PDFDict, PDFDocument, PDFName } from "pdf-lib"

import type * as notarialPdf from "@repo/notarial-pdf"
import {
	danglingReferences,
	EncryptedSealSource,
	initQuanbyCa,
	issueEnpCertificate,
	issueSealCertificate,
	keystoreSigningKey,
	parseP12,
	releaseKeystore,
	SessionKeystoreSource,
	TrustAnchorStore,
	verifyPadesSignatures,
	wrapPkcs8,
} from "@repo/signing"

import {
	qlegalRowsToNotarialRenderInput,
	type QlegalNotarialRows,
} from "@/common/notarial/qlegal-notarial-render-adapter"

import { composeQsignNotarizedPackage } from "./qsign-notarize-package"

/**
 * QA blockers on PDFs signed elsewhere: the real package (repair, merge, certificate, stamp, the ENP
 * signature and the platform seal), composed from the uploaded original, signed by a throwaway CA
 * kept in a temp dir. Before the fix the cross-reference-stream DocuSign file was refused with
 * PDF_UNUSUAL_STRUCTURE and the big certified file sealed to `/Fields [%EO 0 R 71 0 R]`.
 * Set PRESIGNED_SEAL_OUT to a directory to write the sealed files out for a pyHanko check.
 */
jest.mock("@/common/database/database.client", () => ({
	db: {},
	dbPool: { end: async () => undefined },
}))

jest.mock("@repo/notarial-pdf", () => {
	const actual = jest.requireActual<typeof notarialPdf>("@repo/notarial-pdf")
	return { ...actual, generateVerificationCode: () => "7F3KM9D2BX" }
})

const FIXTURES = join(
	__dirname,
	"../../../../../../packages/contracts/src/utils/__fixtures__/presigned-pdf"
)
const CA_PASSPHRASE = "throwaway-ca-passphrase"
const P12_PASSPHRASE = "throwaway-enp-passphrase"
const ENP_NAME = "Elena Cruz Santos"
const TINY_PNG =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")

jest.setTimeout(180_000)

describe("notarizing a PDF signed elsewhere", () => {
	const roots: string[] = []
	let anchors: TrustAnchorStore
	/** Public certificates of the throwaway CA, written next to the sealed files for pyHanko. */
	let anchorPems: string[] = []
	let signingKey: Awaited<ReturnType<typeof keystoreSigningKey>>
	let certificate: ReturnType<typeof parseP12>["summary"]
	let orgSeal: EncryptedSealSource

	beforeAll(async () => {
		const root = mkdtempSync(join(tmpdir(), "qua504-ca-"))
		roots.push(root)
		const keyDir = join(root, "keys")
		const caDir = join(root, "ca")
		const now = new Date("2026-10-15T02:00:00.000Z")
		const until = new Date("2028-10-15T02:00:00.000Z")
		initQuanbyCa({
			keyDir,
			outDir: caDir,
			passphrase: CA_PASSPHRASE,
			crlUrl: "http://127.0.0.1/qua504-crl",
			now,
		})
		const p12Path = issueEnpCertificate({
			caDir,
			keyDir,
			keyPassphrase: CA_PASSPHRASE,
			p12Passphrase: P12_PASSPHRASE,
			outPath: join(root, "enp.p12"),
			name: ENP_NAME,
			rollNumber: "88421",
			email: "elena@notario.example",
			validUntil: until,
			now,
		}).outPath
		const source = new SessionKeystoreSource(readFileSync(p12Path), P12_PASSPHRASE)
		const parsed = parseP12(readFileSync(p12Path), P12_PASSPHRASE)
		certificate = parsed.summary
		releaseKeystore(parsed)
		signingKey = await keystoreSigningKey(source)
		anchorPems = [
			readFileSync(join(caDir, "root.pem"), "utf8"),
			readFileSync(join(caDir, "issuing.pem"), "utf8"),
		]
		anchors = TrustAnchorStore.fromPem(anchorPems)
		const seal = issueSealCertificate({
			caDir,
			keyDir,
			keyPassphrase: CA_PASSPHRASE,
			validUntil: until,
			now,
		})
		const kek = randomBytes(32)
		orgSeal = new EncryptedSealSource({
			certificatePem: seal.certificatePem,
			chainPem: seal.chainPem,
			encryptedPrivateKey: wrapPkcs8(seal.privateKeyPem, kek),
			kek,
		})
	})

	afterAll(() => {
		for (const root of roots) rmSync(root, { recursive: true, force: true })
	})

	it.each([
		["docusign-like-xrefstream-signed.pdf", 2],
		["big-signed-certified.pdf", 30],
		["signed-certified-nochange.pdf", 2],
		["signed-visible-xrefstream.pdf", 2],
	])("%s: seals, both signatures verify, every form reference resolves", async (name, pages) => {
		const original = new Uint8Array(readFileSync(join(FIXTURES, name)))
		const before = sha256(original)

		const sealed = await composeQsignNotarizedPackage({
			originalPdf: original,
			signatures: [],
			renderInput: qlegalRowsToNotarialRenderInput(rows()),
			signingKey,
			certificate,
			orgSeal,
		})

		// The evidence (the uploaded original) is never modified by sealing.
		expect(sha256(original)).toBe(before)

		const out = process.env.PRESIGNED_SEAL_OUT
		if (out) {
			mkdirSync(out, { recursive: true })
			writeFileSync(join(out, `sealed-package-${name}`), sealed)
			anchorPems.forEach((pem, index) =>
				writeFileSync(join(out, `trust-package-${index}.pem`), pem)
			)
		}

		const verified = verifyPadesSignatures(sealed, { anchors })
		expect(verified.signatures).toHaveLength(2)
		for (const signature of verified.signatures) {
			expect(signature.signatureIntact).toBe(true)
			expect(signature.chainTrusted).toBe(true)
		}
		expect(verified.signatures.at(-1)!.coversWholeDocument).toBe(true)

		const document = await PDFDocument.load(sealed, { updateMetadata: false })
		// The content pages plus the notarial certificate page.
		expect(document.getPageCount()).toBe(pages + 1)
		expect(danglingReferences(document)).toEqual([])
		expect(document.catalog.has(PDFName.of("Perms"))).toBe(false)
		const fields = document.catalog
			.lookup(PDFName.of("AcroForm"), PDFDict)
			.lookup(PDFName.of("Fields"), PDFArray)
		expect(fields.size()).toBe(2)
		for (const entry of fields.asArray()) {
			const field = document.context.lookup(entry, PDFDict)
			expect(field.lookup(PDFName.of("FT"))).toBe(PDFName.of("Sig"))
			expect(field.lookup(PDFName.of("V"), PDFDict).has(PDFName.of("ByteRange"))).toBe(true)
		}
	})
})

function rows(): QlegalNotarialRows {
	return {
		kind: "quicksign",
		enp: {
			userId: "enp-1",
			sealDisplayName: ENP_NAME,
			firstName: "Elena Maria",
			middleName: "Bautista",
			lastName: "Santos",
			suffix: null,
			rollNo: "88421",
			npnCommissionNo: "NPN-77",
			commissionValidUntil: new Date("2028-12-31T00:00:00.000Z"),
			ptrNo: "PTR-1",
			ptrDate: new Date("2026-01-15T00:00:00.000Z"),
			ptrLocation: "Cebu City",
			ibpNo: "IBP-1",
			ibpDate: "Jan 15, 2026",
			ibpChapter: "Cebu",
			mcleNo: "MCLE-1",
			mcleDate: new Date("2026-01-15T00:00:00.000Z"),
			mcleStatus: "practicing",
			ulasCompliance: "ULAS-1",
			notaryAddress: "1 Host Street, Cebu",
			homeStreet: null,
			barangay: null,
			cityProvince: "Cebu",
			ledgerSignatureImageData: TINY_PNG,
			governmentIdType: null,
			latestHypervergeTxnId: null,
		},
		email: "elena@notario.example",
		act: {
			actNumber: "15",
			actType: "acknowledgment",
			title: "Special Power of Attorney",
			pageNo: "3",
			bookNo: "10",
			entryNumber: "15-003-10-2026",
			executedAt: new Date("2026-10-15T02:00:00.000Z"),
			appointmentId: "appt-1",
		},
		receipt: {
			transactionNo: "BIR-REF-7781",
			paidAt: new Date("2026-10-14T01:30:00.000Z"),
			amountCentavos: 25000,
			atcCode: "DS010",
			edstCount: 1,
			// Upstream 536f51118 made the per-stamp list required; null keeps the single-stamp receipt.
			edstStamps: null,
			edstEntryNumber: "15-003-10-2026",
			documentType: "Special Power of Attorney",
			notarizationType: "acknowledgment",
		},
		affiants: [
			{
				fullName: "Ada Lovelace",
				competentEvidence: {
					idType: "LTO Driver's License",
					idNumber: "DL-100",
					issuedOn: "2020-01-15",
					issuedPlace: "Cebu City",
				},
			},
		],
		notarizationType: "acknowledgment",
		sessionMode: "in_person",
		ipLocation: "Cebu City, Cebu, Philippines",
		notarizedAt: new Date("2026-10-15T02:00:00.000Z"),
		verifyOrigin: "https://notario.ph",
	}
}
