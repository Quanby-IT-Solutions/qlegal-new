import { createHash, randomBytes } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { inflateSync } from "node:zlib"
import {
	decodePDFRawStream,
	PDFArray,
	PDFDocument,
	PDFRawStream,
	rgb,
	StandardFonts,
} from "pdf-lib"

import type * as notarialPdf from "@repo/notarial-pdf"
import { stampNotarialDocumentPages } from "@repo/notarial-pdf"
import {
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
import * as sanitizeModule from "@/common/signing/sanitize-pdf"

import { composeQsignNotarizedPackage } from "./qsign-notarize-package"

/**
 * QUA-631: a many-page file and several files in one appointment. Each compose below is the real
 * package (repair, merge, certificate, stamp, PAdES), signed by a throwaway CA kept in a temp dir.
 */
jest.mock("@/common/database/database.client", () => ({
	db: {},
	dbPool: { end: async () => undefined },
}))

jest.mock("@repo/notarial-pdf", () => {
	const actual = jest.requireActual<typeof notarialPdf>("@repo/notarial-pdf")
	return {
		...actual,
		stampNotarialDocumentPages: jest.fn(actual.stampNotarialDocumentPages),
		generateVerificationCode: () => "7F3KM9D2BX",
	}
})
jest.mock("@/common/signing/sanitize-pdf", () => {
	const actual = jest.requireActual<typeof sanitizeModule>("@/common/signing/sanitize-pdf")
	return { ...actual, sanitizePdfBytes: jest.fn(actual.sanitizePdfBytes) }
})
const stampSpy = stampNotarialDocumentPages as unknown as jest.Mock
const sanitizeSpy = sanitizeModule.sanitizePdfBytes as unknown as jest.Mock

const CA_PASSPHRASE = "throwaway-ca-passphrase"
const P12_PASSPHRASE = "throwaway-enp-passphrase"
const ENP_NAME = "Elena Cruz Santos"
const TINY_PNG =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="

jest.setTimeout(180_000)

describe("many pages and many files in one session (QUA-631)", () => {
	const roots: string[] = []
	let anchors: TrustAnchorStore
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
		anchors = TrustAnchorStore.fromPem([
			readFileSync(join(caDir, "root.pem"), "utf8"),
			readFileSync(join(caDir, "issuing.pem"), "utf8"),
		])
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

	const compose = (pdf: Uint8Array) =>
		composeQsignNotarizedPackage({
			originalPdf: pdf,
			signatures: [],
			renderInput: qlegalRowsToNotarialRenderInput(rows()),
			signingKey,
			certificate,
			orgSeal,
		})

	async function documentWithPages(count: number, label: string): Promise<Uint8Array> {
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		for (let i = 1; i <= count; i++) {
			const page = pdf.addPage([595.28, 841.89])
			page.drawText(`${label} clause ${i}`, { x: 72, y: 600, size: 12, font, color: rgb(0, 0, 0) })
		}
		return pdf.save()
	}

	/** What the stamp left on one page: how many images it drew, and its text. */
	async function stampOn(bytes: Uint8Array, index: number) {
		const pdf = await PDFDocument.load(bytes, { updateMetadata: false })
		const page = pdf.getPages()[index]!
		const contents = page.node.Contents()
		const refs = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : []
		let text = ""
		for (const ref of refs) {
			const stream = pdf.context.lookup(ref)
			if (stream instanceof PDFRawStream) {
				text += `${Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1")}\n`
			}
		}
		text = text.replace(/<([\da-f\s]+)>/gi, (token, hex: string) => {
			const clean = hex.replace(/\s/g, "")
			return clean.length % 2 === 0 ? Buffer.from(clean, "hex").toString("latin1") : token
		})
		return { images: (text.match(/\/[A-Za-z0-9_.-]+\s+Do\b/g) ?? []).length, text }
	}

	/** Every content page has the header (two logos), the seal card, and its own "Page i of N". */
	async function expectEveryContentPageStamped(bytes: Uint8Array, contentPages: number) {
		const loaded = await PDFDocument.load(bytes, { updateMetadata: false })
		const total = loaded.getPageCount()
		expect(total).toBe(contentPages + 1)
		for (let index = 0; index < contentPages; index++) {
			const { images, text } = await stampOn(bytes, index)
			// Two header logos and at least the seal card.
			expect(images).toBeGreaterThanOrEqual(3)
			expect(text).toContain(`Page ${index + 1} of ${total}`)
			// No other page's number is on this page.
			for (const other of [index, index + 2]) {
				if (other >= 1 && other <= total) expect(text).not.toContain(`Page ${other} of ${total}`)
			}
		}
	}

	it("AC2: every content page of a 60-page document gets its header, seal card and Page i of N", async () => {
		stampSpy.mockClear()
		const bytes = await compose(await documentWithPages(60, "Long agreement"))
		const skips = await (stampSpy.mock.results[0]!.value as Promise<unknown[]>)
		expect(skips).toEqual([])
		await expectEveryContentPageStamped(bytes, 60)
		const verified = verifyPadesSignatures(bytes, { anchors })
		expect(verified.signatures).toHaveLength(2)
		expect(verified.signatures.every(signature => signature.signatureIntact)).toBe(true)
	})

	it("AC6: fifty-page-with-footer.pdf has every content page stamped with the right Page i of N", async () => {
		const fixture = new Uint8Array(
			readFileSync(join(__dirname, "__fixtures__/fifty-page-with-footer.pdf"))
		)
		expect((await PDFDocument.load(fixture)).getPageCount()).toBe(50)
		stampSpy.mockClear()
		const bytes = await compose(fixture)
		const skips = await (stampSpy.mock.results[0]!.value as Promise<unknown[]>)
		expect(skips).toEqual([])
		await expectEveryContentPageStamped(bytes, 50)
		// The fixture's own footer already prints "Page i of 51", so the stamp is shown by what it
		// adds: no images on the input page, and one more "Page i of 51" on the output page.
		const occurrences = (text: string, label: string) => text.split(label).length - 1
		for (let index = 0; index < 50; index++) {
			const label = `Page ${index + 1} of 51`
			const before = await stampOn(fixture, index)
			const after = await stampOn(bytes, index)
			expect(before.images).toBe(0)
			expect(occurrences(after.text, label)).toBe(occurrences(before.text, label) + 1)
		}
		const text = inflatedText(bytes)
		expect(text).toContain("Page 1 of 51")
		expect(text).toContain("Page 50 of 51")
		expect(text).toContain("Page 51 of 51")
		expect(text).not.toContain("Page 52 of 51")
	})

	it("AC7: two files in one appointment never share sealed bytes or page numbers", async () => {
		const [a, b] = await Promise.all([
			compose(await documentWithPages(7, "Deed A")),
			compose(await documentWithPages(4, "Deed B")),
		])
		expect(createHash("sha256").update(a).digest("hex")).not.toBe(
			createHash("sha256").update(b).digest("hex")
		)
		expect((await PDFDocument.load(a)).getPageCount()).toBe(8)
		expect((await PDFDocument.load(b)).getPageCount()).toBe(5)
		const textA = inflatedText(a)
		const textB = inflatedText(b)
		// Each file counts only its own pages.
		expect(textA).toContain("Page 8 of 8")
		expect(textA).not.toMatch(/Page \d+ of 5\b/)
		expect(textB).toContain("Page 5 of 5")
		expect(textB).not.toMatch(/Page \d+ of 8\b/)
		expect(textA).toContain("Deed A clause 7")
		expect(textA).not.toContain("Deed B")
		expect(textB).toContain("Deed B clause 4")
		expect(textB).not.toContain("Deed A")
		await expectEveryContentPageStamped(a, 7)
		await expectEveryContentPageStamped(b, 4)
		// Each one carries its own valid signature over its own bytes.
		for (const bytes of [a, b]) {
			const verified = verifyPadesSignatures(bytes, { anchors })
			expect(verified.signatures.every(signature => signature.signatureIntact)).toBe(true)
		}
	})

	it("AC3: a file already repaired before the transaction is not repaired again inside it", async () => {
		const original = await documentWithPages(3, "Deed C")
		sanitizeSpy.mockClear()
		await composeQsignNotarizedPackage({
			originalPdf: original,
			preSanitized: true,
			signatures: [],
			renderInput: qlegalRowsToNotarialRenderInput(rows()),
			signingKey,
			certificate,
			orgSeal: null,
		})
		expect(sanitizeSpy).not.toHaveBeenCalled()
		await composeQsignNotarizedPackage({
			originalPdf: original,
			signatures: [],
			renderInput: qlegalRowsToNotarialRenderInput(rows()),
			signingKey,
			certificate,
			orgSeal: null,
		})
		expect(sanitizeSpy).toHaveBeenCalledTimes(1)
	})
})

function inflatedText(bytes: Uint8Array): string {
	const raw = Buffer.from(bytes).toString("latin1")
	let all = ""
	for (const match of raw.matchAll(/stream\r?\n([\s\S]*?)endstream/g)) {
		const body = Buffer.from(match[1]!, "latin1")
		try {
			all += `${inflateSync(body).toString("latin1")}\n`
		} catch {
			all += `${body.toString("latin1")}\n`
		}
	}
	return all.replace(/<([\da-f\s]+)>/gi, (token, hex: string) => {
		const clean = hex.replace(/\s/g, "")
		if (clean.length % 2 !== 0) return token
		return Buffer.from(clean, "hex").toString("latin1")
	})
}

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
