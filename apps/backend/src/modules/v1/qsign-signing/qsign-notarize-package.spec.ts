import { Logger } from "@nestjs/common"
import { createHash, randomBytes } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { inflateSync } from "node:zlib"
import { ORPCError } from "@orpc/server"
import {
	decodePDFRawStream,
	PDFArray,
	PDFDocument,
	PDFName,
	PDFRawStream,
	rgb,
	StandardFonts,
	type PDFFont,
	type PDFPage,
} from "pdf-lib"

import type * as notarialPdf from "@repo/notarial-pdf"
import { stampNotarialDocumentPages } from "@repo/notarial-pdf"
import {
	EncryptedSealSource,
	initQuanbyCa,
	issueEnpCertificate,
	issueSealCertificate,
	keystoreSigningKey,
	PadesArchiver,
	parseP12,
	releaseKeystore,
	SEAL_COMMON_NAME,
	SessionKeystoreSource,
	TimestampError,
	TrustAnchorStore,
	verifyPadesSignatures,
	wrapPkcs8,
	type CertificateSource,
} from "@repo/signing"

import {
	qlegalRowsToNotarialRenderInput,
	type QlegalNotarialRows,
} from "@/common/notarial/qlegal-notarial-render-adapter"

import {
	composeQsignNotarizedPackage,
	composeQsignNotarizedPackageWithReport,
	NOTARY_SIGNATURE_MISSING,
	NOTARY_SIGNATURE_MISSING_MESSAGE,
	withNotaryCertificateInk,
	type NotarizedPackageInput,
} from "./qsign-notarize-package"

/**
 * FEAT-008 package: a throwaway CA signs the composed PDF, and one changed
 * byte makes that signature invalid. Key material stays in a temp directory
 * and is deleted with the suite. Nothing here is a committed key.
 */
jest.mock("@/common/database/database.client", () => ({
	db: {},
	dbPool: { end: async () => undefined },
}))

// Wraps the real stamp so a test can read what the package asked it to draw.
jest.mock("@repo/notarial-pdf", () => {
	const actual = jest.requireActual<typeof notarialPdf>("@repo/notarial-pdf")
	return {
		...actual,
		stampNotarialDocumentPages: jest.fn(actual.stampNotarialDocumentPages),
		// A fixed code keeps the verification text line, and so the page bytes,
		// the same on every run (the v10 identity test below hashes them).
		generateVerificationCode: () => "7F3KM9D2BX",
	}
})
const stampSpy = stampNotarialDocumentPages as unknown as jest.Mock

const CA_PASSPHRASE = "throwaway-ca-passphrase"
const P12_PASSPHRASE = "throwaway-enp-passphrase"
const ENP_NAME = "Elena Cruz Santos"
const TINY_PNG =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="

jest.setTimeout(180_000)

describe("qsign notarized package PAdES", () => {
	const roots: string[] = []
	let anchors: TrustAnchorStore
	let signingKey: Awaited<ReturnType<typeof keystoreSigningKey>>
	let certificate: ReturnType<typeof parseP12>["summary"]
	let orgSeal: EncryptedSealSource
	let original: Uint8Array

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
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		const page = pdf.addPage([595.28, 841.89])
		page.drawText("Affidavit", { x: 72, y: 720, size: 16, font, color: rgb(0, 0, 0) })
		original = await pdf.save()
	})

	afterAll(() => {
		for (const root of roots) rmSync(root, { recursive: true, force: true })
	})

	it("shows the ENP signature as valid, and one changed byte makes it invalid", async () => {
		const bytes = await composeQsignNotarizedPackage({
			originalPdf: original,
			signatures: [
				{
					id: "field-1",
					signatureValue: "Ada Lovelace",
					signatureType: "typed",
					x: 72,
					y: 140,
					width: 160,
					height: 40,
					pageNumber: 1,
					rotation: 0,
				},
			],
			renderInput: qlegalRowsToNotarialRenderInput(rows()),
			signingKey,
			certificate,
			orgSeal: null,
		})
		const loaded = await PDFDocument.load(bytes)
		expect(loaded.getPageCount()).toBeGreaterThan(1)

		const verified = verifyPadesSignatures(bytes, { anchors })
		expect(verified.signatures).toHaveLength(1)
		expect(verified.signatures[0]).toMatchObject({
			signatureIntact: true,
			chainTrusted: true,
			failureReason: null,
			coversWholeDocument: true,
		})
		expect(verified.signatures[0]?.certificate?.subjectCommonName).toBe(ENP_NAME)

		const tampered = new Uint8Array(bytes)
		tampered[200] = tampered[200]! ^ 0xff
		const broken = verifyPadesSignatures(tampered, { anchors })
		expect(broken.signatures.some(signature => signature.signatureIntact)).toBe(false)
	})

	it("stamps the seal card on document pages only, and the signature covers that stamp", async () => {
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		for (const size of [
			[595, 842],
			[612, 792],
			[842, 595],
		] as const) {
			const page = pdf.addPage([size[0], size[1]])
			page.drawText("Uploaded clause", { x: 72, y: size[1] / 2, size: 12, font })
		}
		const bytes = await composeQsignNotarizedPackage({
			originalPdf: await pdf.save(),
			signatures: [],
			renderInput: qlegalRowsToNotarialRenderInput(rows()),
			signingKey,
			certificate,
			orgSeal: null,
		})
		const loaded = await PDFDocument.load(bytes)
		expect(loaded.getPageCount()).toBe(4)
		const text = inflatedText(bytes)
		expect(text).toContain("Page 1 of 4")
		expect(text).toContain("Page 2 of 4")
		expect(text).toContain("Page 3 of 4")
		expect(text).toContain("Page 4 of 4")
		expect(text).toContain("Elena Cruz Santos")
		expect(text).toContain("Roll of Attorneys No. 88421")
		expect(text).toContain("SC Microsite Page showing the ENP Verification Portals")
		expect(text).toContain("https://sc.judiciary.gov.ph/accredited-enp-verification-portals")

		const verified = verifyPadesSignatures(bytes, { anchors })
		expect(verified.signatures[0]).toMatchObject({
			signatureIntact: true,
			coversWholeDocument: true,
			failureReason: null,
		})
		const tampered = new Uint8Array(bytes)
		const streamAt = Buffer.from(bytes).indexOf("stream")
		expect(streamAt).toBeGreaterThan(0)
		tampered[streamAt + 24] = tampered[streamAt + 24]! ^ 0xff
		const broken = verifyPadesSignatures(tampered, { anchors })
		expect(broken.signatures.some(signature => signature.signatureIntact)).toBe(false)
	})

	describe("PDFs the signing parser chokes on prepare, sign and seal (QUA-629)", () => {
		const dir = join(__dirname, "../../../../../../packages/signing/src/__fixtures__/pdf-structure")
		const fixture = (name: string) => new Uint8Array(readFileSync(join(dir, `${name}.pdf`)))
		const compose = (pdf: Uint8Array) =>
			composeQsignNotarizedPackage({
				originalPdf: pdf,
				signatures: [],
				renderInput: qlegalRowsToNotarialRenderInput(rows()),
				signingKey,
				certificate,
				orgSeal,
			})

		for (const name of [
			"pages-xref-points-at-info",
			"pages-xref-points-at-info-byterange-text",
			"pdflib-default-xref-stream",
			"direct-info-escaped-parens",
			"indirect-info-escaped-parens",
			"slash-in-creator-before-root",
			"moa-like-2page-with-footer",
		]) {
			it(`${name}: the ENP signature and the platform seal both verify`, async () => {
				const bytes = await compose(fixture(name))
				const verified = verifyPadesSignatures(bytes, { anchors })
				expect(verified.signatures).toHaveLength(2)
				for (const signature of verified.signatures) {
					expect(signature).toMatchObject({ signatureIntact: true, failureReason: null })
				}
				// The original pages are all still there, plus the certificate page.
				const loaded = await PDFDocument.load(bytes)
				expect(loaded.getPageCount()).toBeGreaterThanOrEqual(3)
			})
		}

		it("a corrupt file is a 400 with the friendly message and a code, never the parser's text", async () => {
			for (const name of ["garbage-trailer-after-eof", "root-value-is-info-keys"]) {
				const error = await compose(fixture(name)).then(
					() => null,
					(caught: unknown) => caught as ORPCError<string, unknown>
				)
				expect(error).toBeInstanceOf(ORPCError)
				expect(error!.status).toBe(400)
				expect(error!.code).toBe("BAD_REQUEST")
				expect(error!.message).toMatch(/could not be read as a PDF/i)
				expect(error!.message).not.toMatch(/Failed to (locate|parse)|Expected next byte|offset/i)
				expect(error!.data).toEqual({ code: "PDF_UNREADABLE" })
			}
		})

		it("an encrypted file is a 400 with PDF_ENCRYPTED", async () => {
			const doc = await PDFDocument.create()
			doc.addPage([200, 200])
			doc.context.trailerInfo.Encrypt = doc.context.register(
				doc.context.obj({ Filter: PDFName.of("Standard"), V: 1, R: 2, P: -4 })
			)
			const error = await compose(await doc.save({ useObjectStreams: false })).then(
				() => null,
				(caught: unknown) => caught as ORPCError<string, unknown>
			)
			expect(error).toBeInstanceOf(ORPCError)
			expect(error!.status).toBe(400)
			expect(error!.data).toEqual({ code: "PDF_ENCRYPTED" })
		})
	})

	describe("layout version of the certificate page (QUA-561)", () => {
		// v11 draws the owner's reference header logos (133.228 x 33.307 pt); v10
		// and every older version draw the original pair at other widths.
		const REFERENCE_LOGO = "133.228348 0 0 33.307087"

		async function composeJurat(layoutVersion?: number) {
			const input = qlegalRowsToNotarialRenderInput(juratRows())
			const bytes = await composeQsignNotarizedPackage({
				originalPdf: original,
				signatures: [],
				renderInput: input,
				signingKey,
				certificate,
				orgSeal: null,
				...(layoutVersion === undefined ? {} : { layoutVersion }),
			})
			return { bytes, content: inflatedText(bytes) }
		}

		it("composes a NEW jurat at v11, and the ENP signature is valid until one byte changes", async () => {
			const { bytes, content } = await composeJurat()
			expect(content).toContain(REFERENCE_LOGO)
			expect(content).toContain("Page 2 of 2")
			expect(content).toContain("SC Microsite Page showing the ENP Verification Portals")

			const verified = verifyPadesSignatures(bytes, { anchors })
			expect(verified.signatures).toHaveLength(1)
			expect(verified.signatures[0]).toMatchObject({
				signatureIntact: true,
				chainTrusted: true,
				failureReason: null,
				coversWholeDocument: true,
			})
			expect(verified.signatures[0]?.certificate?.subjectCommonName).toBe(ENP_NAME)

			const tampered = new Uint8Array(bytes)
			tampered[200] = tampered[200]! ^ 0xff
			expect(
				verifyPadesSignatures(tampered, { anchors }).signatures.some(
					signature => signature.signatureIntact
				)
			).toBe(false)
			// A byte inside the certificate page's own content also breaks it.
			const inPage = new Uint8Array(bytes)
			const at = Buffer.from(bytes).indexOf("stream", Math.floor(bytes.length / 3))
			inPage[at + 24] = inPage[at + 24]! ^ 0xff
			expect(
				verifyPadesSignatures(inPage, { anchors }).signatures.some(
					signature => signature.signatureIntact
				)
			).toBe(false)
		})

		it("encodes the ENP commission page, from platform data, in the document-page card QR (QUA-564)", async () => {
			stampSpy.mockClear()
			const input = qlegalRowsToNotarialRenderInput(juratRows())
			await composeQsignNotarizedPackage({
				originalPdf: original,
				signatures: [],
				renderInput: input,
				signingKey,
				certificate,
				orgSeal: null,
			})
			expect(stampSpy).toHaveBeenCalledTimes(1)
			const stamp = stampSpy.mock.calls[0]![1] as { commissionUrl: string; layoutVersion: number }
			expect(stamp.layoutVersion).toBe(11)
			const origin = new URL(input.verifyUrl).origin
			expect(stamp.commissionUrl).toBe(
				`${origin}/verify/enp-commission?commission=${encodeURIComponent(input.enp.commissionNumber)}&roll=${encodeURIComponent(input.enp.rollNumber)}`
			)
			expect(input.enp.commissionNumber).not.toBe("")
		})

		// QUA-562: sha256 of every page's decoded content stream (and page size) of
		// a sealed jurat package. Recorded by running the same compose in a
		// worktree of 4759584, before v10 was touched; zero difference is the bar.
		// Re-record from such a worktree with V10_RECORD=/tmp/out.json.
		// Re-recorded on the QR-drawer change (one merged vector path, pure black): only the
		// QR operators differ; layout coordinates and the visible QR bounds do not.
		const V10_PACKAGE_GOLDEN: Record<number, string[]> = {
			10: ["595.28x841.89:58cebca5b05ac682", "595x842:318599e16f3783c6"],
			9: ["595.28x841.89:73408dd2509c17d5", "595x842:63908de1db26d45a"],
		}

		it.each([10, 9])(
			"a v%i package renders page for page exactly as it did at 4759584 (QUA-562)",
			async version => {
				const { bytes } = await composeJurat(version)
				const got = await pageFingerprints(bytes)
				if (process.env.V10_RECORD) {
					const { writeFileSync } = await import("node:fs")
					writeFileSync(`${process.env.V10_RECORD}.${version}.json`, JSON.stringify(got))
					return
				}
				expect(got).toEqual(V10_PACKAGE_GOLDEN[version])
			}
		)

		it("stamps no document pages for a v10 package (QUA-562)", async () => {
			stampSpy.mockClear()
			await composeJurat(10)
			expect(stampSpy).not.toHaveBeenCalled()
		})

		it("keeps an in-flight document pinned to v10 when its field was placed there", async () => {
			const { bytes, content } = await composeJurat(10)
			expect(content).not.toContain(REFERENCE_LOGO)
			// QUA-562: a v10 package is not stamped with the v11 document-page
			// frame ("Page N of M" labels, the card), it keeps the 4759584 frame.
			expect(content).not.toContain("Page 1 of 2")
			expect(content).not.toContain("Page 2 of 2")
			const verified = verifyPadesSignatures(bytes, { anchors })
			expect(verified.signatures[0]).toMatchObject({
				signatureIntact: true,
				coversWholeDocument: true,
				failureReason: null,
			})
		})

		it("composes an acknowledgment at v11 by default (every act is v11), with a valid signature", async () => {
			const bytes = await composeQsignNotarizedPackage({
				originalPdf: original,
				signatures: [],
				renderInput: qlegalRowsToNotarialRenderInput(rows()),
				signingKey,
				certificate,
				orgSeal: null,
			})
			const content = inflatedText(bytes)
			expect(content).toContain(REFERENCE_LOGO)
			expect(verifyPadesSignatures(bytes, { anchors }).signatures[0]).toMatchObject({
				signatureIntact: true,
				coversWholeDocument: true,
				failureReason: null,
			})
		})

		it("keeps an in-flight acknowledgment pinned to v10 when its field was placed there", async () => {
			const bytes = await composeQsignNotarizedPackage({
				originalPdf: original,
				signatures: [],
				renderInput: qlegalRowsToNotarialRenderInput(rows()),
				signingKey,
				certificate,
				orgSeal: null,
				layoutVersion: 10,
			})
			expect(inflatedText(bytes)).not.toContain(REFERENCE_LOGO)
		})
	})

	it("prefers ceremony locked-field ink over the ledger image", () => {
		const renderInput = qlegalRowsToNotarialRenderInput(rows())
		const ceremonyInk = "data:image/png;base64,ceremony"
		const next = withNotaryCertificateInk(renderInput, ceremonyInk)
		expect(next.enp.signatureImage).toBe(ceremonyInk)
		expect(withNotaryCertificateInk(renderInput, null).enp.signatureImage).toBe(
			renderInput.enp.signatureImage
		)
	})

	it("refuses a missing ENP ledger signature before composing the PDF", async () => {
		const source = rows()
		const renderInput = qlegalRowsToNotarialRenderInput({
			...source,
			enp: { ...source.enp, ledgerSignatureImageData: null },
		})
		const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		const started = Date.now()
		await expect(
			composeQsignNotarizedPackage({
				originalPdf: original,
				signatures: [],
				renderInput,
				signingKey,
				certificate,
				orgSeal: null,
			})
		).rejects.toMatchObject({
			code: "UNPROCESSABLE_CONTENT",
			message: NOTARY_SIGNATURE_MISSING_MESSAGE,
			data: { code: NOTARY_SIGNATURE_MISSING },
		})
		expect(warn).toHaveBeenCalledWith(expect.stringContaining(NOTARY_SIGNATURE_MISSING))
		// The pre-check returns before pdf-lib or PAdES. Composing this fixture takes seconds.
		expect(Date.now() - started).toBeLessThan(1000)
		warn.mockRestore()
	})

	it("shows the ENP and the platform seal as valid", async () => {
		const bytes = await composeQsignNotarizedPackage({
			originalPdf: original,
			signatures: [],
			renderInput: qlegalRowsToNotarialRenderInput(rows()),
			signingKey,
			certificate,
			orgSeal,
		})
		const verified = verifyPadesSignatures(bytes, { anchors })
		expect(verified.signatures).toHaveLength(2)
		expect(verified.signatures.every(signature => signature.signatureIntact)).toBe(true)
		for (const signature of verified.signatures) {
			expect(signature.chainTrusted).toBe(true)
			expect(signature.failureReason).toBeNull()
			const serial = signature.certificate?.serialNumber ?? ""
			expect(serial).toMatch(/^[0-9A-F]{32}$/)
			const first = Number.parseInt(serial.slice(0, 2), 16)
			expect(first).toBeGreaterThanOrEqual(0x01)
			expect(first).toBeLessThanOrEqual(0x7f)
		}
		expect(verified.signatures.at(-1)?.coversWholeDocument).toBe(true)
		// The seal names the accredited FACILITY, the ENP names the notary. Checked
		// through the real signing path, because these two strings are what a
		// relying party reads off a notarized document — permanently.
		const commonNames = verified.signatures.map(
			signature => signature.certificate?.subjectCommonName
		)
		expect(commonNames).toEqual(expect.arrayContaining([ENP_NAME, SEAL_COMMON_NAME]))
		expect(commonNames).not.toContain("Quanby Solutions, Inc.")
		// The operator still appears, in the field that means it.
		const sealDn = verified.signatures.find(
			signature => signature.certificate?.subjectCommonName === SEAL_COMMON_NAME
		)?.certificate?.subjectDistinguishedName
		expect(sealDn).toContain("O=Quanby Solutions, Inc.")
		// And an ENP is not asserted to belong to the operator's organization.
		const enpDn = verified.signatures.find(
			signature => signature.certificate?.subjectCommonName === ENP_NAME
		)?.certificate?.subjectDistinguishedName
		expect(enpDn).not.toContain("Quanby Solutions, Inc.")

		const tampered = new Uint8Array(bytes)
		tampered[200] = tampered[200]! ^ 0xff
		const broken = verifyPadesSignatures(tampered, { anchors })
		expect(broken.signatures.filter(signature => signature.signatureIntact)).toHaveLength(0)
	})

	it("keeps the ENP signature when a timestamp step fails, and records the lower level", async () => {
		const composed = await composeQsignNotarizedPackageWithReport({
			originalPdf: original,
			signatures: [],
			renderInput: qlegalRowsToNotarialRenderInput(rows()),
			signingKey,
			certificate,
			orgSeal: null,
			ltv: () =>
				new PadesArchiver({
					tsa: {
						stamp() {
							return Promise.reject(
								new TimestampError("UNREACHABLE", "The timestamp authority could not be reached.")
							)
						},
					},
					policy: "proceed",
				}),
		})

		expect(composed.padesLevel).toBe("B-B")
		const notes = composed.padesNotes.join("\n")
		expect(notes).toContain("Reached PAdES B-B.")
		expect(notes).toContain("signature timestamp")
		expect(notes).toContain("UNREACHABLE")
		const verified = verifyPadesSignatures(composed.bytes, { anchors })
		expect(verified.signatures).toHaveLength(1)
		expect(verified.signatures[0]?.signatureIntact).toBe(true)
	})

	it("fails the package when a timestamp step fails and the policy is refuse", async () => {
		await expect(
			composeQsignNotarizedPackageWithReport({
				originalPdf: original,
				signatures: [],
				renderInput: qlegalRowsToNotarialRenderInput(rows()),
				signingKey,
				certificate,
				orgSeal: null,
				ltv: () =>
					new PadesArchiver({
						tsa: {
							stamp() {
								return Promise.reject(
									new TimestampError("UNREACHABLE", "The timestamp authority could not be reached.")
								)
							},
						},
						policy: "refuse",
					}),
			})
		).rejects.toBeInstanceOf(TimestampError)
	})

	it("still fails the package when the platform seal cannot be loaded", async () => {
		const brokenSeal: CertificateSource = {
			kind: "org-seal",
			load() {
				return Promise.reject(new Error("The organization seal could not be decrypted."))
			},
		}

		await expect(
			composeQsignNotarizedPackageWithReport({
				originalPdf: original,
				signatures: [],
				renderInput: qlegalRowsToNotarialRenderInput(rows()),
				signingKey,
				certificate,
				orgSeal: brokenSeal,
			})
		).rejects.toThrow(/organization seal could not be decrypted/)
	})

	describe("the frame goes on every content page, over anything (QUA-630 round 2)", () => {
		async function originalWith(
			draw: (page: PDFPage, font: PDFFont) => void,
			pages = 1,
			size: [number, number] = [595.28, 841.89]
		): Promise<Uint8Array> {
			const pdf = await PDFDocument.create()
			const font = await pdf.embedFont(StandardFonts.Helvetica)
			for (let index = 0; index < pages; index += 1) {
				const page = pdf.addPage(size)
				page.drawText(`Clause ${index + 1}`, { x: 72, y: 700, size: 12, font })
				if (index === 0) draw(page, font)
			}
			return pdf.save()
		}

		function compose(originalPdf: Uint8Array) {
			return composeQsignNotarizedPackageWithReport({
				originalPdf,
				signatures: [],
				renderInput: qlegalRowsToNotarialRenderInput(rows()),
				signingKey,
				certificate,
				orgSeal,
			})
		}

		/** One page's own text, in stream order: its copy as a one-page document. */
		async function pageTextOf(bytes: Uint8Array, index: number): Promise<string> {
			const source = await PDFDocument.load(bytes)
			const single = await PDFDocument.create()
			const [copied] = await single.copyPages(source, [index])
			single.addPage(copied!)
			return inflatedText(await single.save())
		}

		/** The card (the ENP's name) and 'Page i of N' are on every content page, the card last. */
		async function expectFrameOnContentPages(bytes: Uint8Array, contentPages: number) {
			const total = (await PDFDocument.load(bytes)).getPageCount()
			for (let index = 0; index < contentPages; index += 1) {
				const text = await pageTextOf(bytes, index)
				expect(text).toContain(`Page ${index + 1} of ${total}`)
				expect(text).toContain("Elena Cruz Santos")
			}
		}

		function expectBothSignaturesVerify(bytes: Uint8Array) {
			const verified = verifyPadesSignatures(bytes, { anchors })
			expect(verified.signatures).toHaveLength(2)
			expect(verified.signatures.every(signature => signature.signatureIntact)).toBe(true)
		}

		it("a footer rule through the card band: nothing is reported, the card and label are on, both signatures verify", async () => {
			const { bytes, frameSkips } = await compose(
				await originalWith((page, font) => {
					page.drawText("SAMPLE MEMORANDUM OF AGREEMENT - FOR REFERENCE ONLY", {
						x: 36,
						y: 28,
						size: 8,
						font,
					})
					page.drawLine({
						start: { x: 36, y: 22 },
						end: { x: 559, y: 22 },
						thickness: 0.5,
						color: rgb(0, 0, 0),
					})
				})
			)
			expect(frameSkips).toEqual([])
			await expectFrameOnContentPages(bytes, 1)
			expectBothSignaturesVerify(bytes)
		})

		it("ink in the bottom-right corner (a '1/3') gets the card on top, and the seal verifies", async () => {
			const { bytes, frameSkips } = await compose(
				await originalWith((page, font) => {
					page.drawText("1/3", { x: 520, y: 20, size: 8, font })
				}, 2)
			)
			expect(frameSkips).toEqual([])
			await expectFrameOnContentPages(bytes, 2)
			expectBothSignaturesVerify(bytes)
		})

		it("a page-sized background gets the header, the label and the card, and the seal verifies", async () => {
			const { bytes, frameSkips } = await compose(
				await originalWith(page => {
					page.drawRectangle({
						x: 0,
						y: 0,
						width: 595.28,
						height: 841.89,
						color: rgb(0.9, 0.9, 0.9),
					})
				})
			)
			expect(frameSkips).toEqual([])
			await expectFrameOnContentPages(bytes, 1)
			expectBothSignaturesVerify(bytes)
		})

		it("the owner's moa-like-2page-with-footer: both content pages get the card and 'Page i of N'", async () => {
			const original = new Uint8Array(
				readFileSync(
					join(
						__dirname,
						"../../../../../../packages/signing/src/__fixtures__/pdf-structure/moa-like-2page-with-footer.pdf"
					)
				)
			)
			const { bytes, frameSkips } = await compose(original)
			expect(frameSkips).toEqual([])
			await expectFrameOnContentPages(bytes, 2)
			expectBothSignaturesVerify(bytes)
		})

		it("a page too small for the card is still reported and logged (the QUA-567 rule), and still seals", async () => {
			const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
			const { bytes, frameSkips } = await compose(
				await originalWith(() => undefined, 1, [200, 400])
			)
			expect(frameSkips.map(skip => skip.part)).toEqual(["header", "footer"])
			expect(frameSkips.every(skip => skip.code === "PAGE_TOO_SMALL")).toBe(true)
			expect(frameSkips[1]).toMatchObject({
				pageNumber: 1,
				part: "footer",
				code: "PAGE_TOO_SMALL",
				message: "Page 1: The seal card was left off because the page is too small to hold it.",
			})
			expect(warn).toHaveBeenCalledWith(expect.stringContaining("Page 1 footer skipped"))
			warn.mockRestore()
			expectBothSignaturesVerify(bytes)
		})

		it("a clean-margin document reports nothing and every page has the card and its label", async () => {
			const { bytes, frameSkips } = await compose(await originalWith(() => undefined, 3))
			expect(frameSkips).toEqual([])
			await expectFrameOnContentPages(bytes, 3)
		})

		it("the bytes-only entry point still returns the sealed PDF", async () => {
			const bytes = await composeQsignNotarizedPackage({
				originalPdf: await originalWith(() => undefined),
				signatures: [],
				renderInput: qlegalRowsToNotarialRenderInput(rows()),
				signingKey,
				certificate,
				orgSeal: null,
			})
			expect(Buffer.from(bytes).subarray(0, 4).toString("ascii")).toBe("%PDF")
		})
	})

	describe("PDF/A-2b seal, never encrypted (QSIGN_PDFA_ENABLED)", () => {
		function composeWithPdfa(pdfa: NotarizedPackageInput["pdfa"]) {
			return composeQsignNotarizedPackageWithReport({
				originalPdf: original,
				signatures: [],
				renderInput: qlegalRowsToNotarialRenderInput(rows()),
				signingKey,
				certificate,
				orgSeal,
				pdfa,
			})
		}
		const ENCRYPT = /\/Encrypt[\s/<\d]/

		it("flag off: signed as composed, no PDF/A outcome, no open password", async () => {
			const composed = await composeWithPdfa(null)
			expect(composed.pdfa).toBeUndefined()
			expect(Buffer.from(composed.bytes).toString("latin1")).not.toMatch(ENCRYPT)
			expect(verifyPadesSignatures(composed.bytes, { anchors }).signatures).toHaveLength(2)
		})

		it("converted: PDF/A-2b, unencrypted, and both signatures verify", async () => {
			// Ghostscript is not on CI, so the conversion hands back the stamped bytes; the repair,
			// PDF/A finalize and the PDF/A signing options still run for real.
			const composed = await composeWithPdfa({
				deadlineAt: Date.now() + 60_000,
				timeoutMs: 30_000,
				convert: async pdf => ({ ok: true as const, bytes: pdf }),
			})
			expect(composed.pdfa).toEqual({ status: "pdfa_2b" })
			const text = Buffer.from(composed.bytes).toString("latin1")
			expect(text).not.toMatch(ENCRYPT)
			expect(text).toContain("pdfaid:part")
			const verified = verifyPadesSignatures(composed.bytes, { anchors })
			expect(verified.signatures).toHaveLength(2)
			expect(verified.signatures.every(signature => signature.signatureIntact)).toBe(true)
			expect(verified.signatures.at(-1)?.coversWholeDocument).toBe(true)
		})

		it("a failed conversion falls back to a plain signed PDF and says why", async () => {
			const convert = jest.fn(async () => ({ ok: false as const, reason: "gs missing" }))
			const composed = await composeWithPdfa({
				deadlineAt: Date.now() + 60_000,
				timeoutMs: 30_000,
				convert,
			})
			expect(convert).toHaveBeenCalledTimes(1)
			expect(composed.pdfa).toEqual({
				status: "fallback",
				error: "PDF/A conversion failed: gs missing",
			})
			const text = Buffer.from(composed.bytes).toString("latin1")
			expect(text).not.toMatch(ENCRYPT)
			expect(text).not.toContain("pdfaid:part")
			const verified = verifyPadesSignatures(composed.bytes, { anchors })
			expect(verified.signatures).toHaveLength(2)
			expect(verified.signatures.every(signature => signature.signatureIntact)).toBe(true)
		})

		it("a conversion that throws is caught and falls back, never thrown", async () => {
			const composed = await composeWithPdfa({
				deadlineAt: Date.now() + 60_000,
				timeoutMs: 30_000,
				convert: async () => {
					throw new Error("boom")
				},
			})
			expect(composed.pdfa).toEqual({ status: "fallback", error: "PDF/A conversion failed: boom" })
			expect(Buffer.from(composed.bytes).subarray(0, 4).toString("ascii")).toBe("%PDF")
		})

		it("too little time left before the seal cap: no conversion, plain signed PDF", async () => {
			const convert = jest.fn()
			const composed = await composeWithPdfa({
				deadlineAt: Date.now() + 1_000,
				timeoutMs: 30_000,
				convert,
			})
			expect(convert).not.toHaveBeenCalled()
			expect(composed.pdfa?.status).toBe("fallback")
		})

		it("a conversion past its budget times out and falls back", async () => {
			const composed = await composeWithPdfa({
				deadlineAt: Date.now() + 60_000,
				timeoutMs: 5_000,
				convert: () => new Promise(() => undefined),
			})
			expect(composed.pdfa).toEqual({
				status: "fallback",
				error: "PDF/A conversion timed out after 5000 ms",
			})
		}, 15_000)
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

/** The same fixture notary and signer, as a jurat. */
function juratRows(): QlegalNotarialRows {
	const base = rows()
	return {
		...base,
		act: { ...base.act, actType: "jurat" },
		receipt: { ...base.receipt, notarizationType: "jurat" },
		notarizationType: "jurat",
	} as QlegalNotarialRows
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

/** Each page's decoded content stream and size, hashed. Metadata-free. */
async function pageFingerprints(bytes: Uint8Array): Promise<string[]> {
	const pdf = await PDFDocument.load(bytes, { updateMetadata: false })
	return pdf.getPages().map(page => {
		const contents = page.node.Contents()
		const refs = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : []
		const hash = createHash("sha256")
		for (const ref of refs) {
			const stream = pdf.context.lookup(ref)
			if (stream instanceof PDFRawStream)
				hash.update(Buffer.from(decodePDFRawStream(stream).decode()))
		}
		const { width, height } = page.getSize()
		return `${width}x${height}:${hash.digest("hex").slice(0, 16)}`
	})
}
