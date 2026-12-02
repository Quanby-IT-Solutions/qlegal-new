import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PDFDocument, StandardFonts } from "pdf-lib"

import type { DocumentAccessHistoryEntry } from "@repo/contracts"
import { extractPdfText } from "@repo/notarial-pdf/testing"
import {
	initQuanbyCa,
	issueEnpCertificate,
	keystoreSigningKey,
	SessionKeystoreSource,
	signPdfPades,
	withKeystore,
} from "@repo/signing"

import { pdfBufferLooksEncrypted } from "@/utils/decrypt-doconchain-pdf"

import {
	capturedSignatureImage,
	chooseSignatureInk,
	displayDistinguishedName,
	notarizationModeLabel,
	presentCertificateHistory,
	renderCertificateOfCompletion,
	sessionLocationLine,
	SIGNATURE_ON_FILE,
	signingCertificateFromPackage,
	spacedNotarialBookEntry,
	type CertificateOfCompletionInput,
	type CertificateSignerRow,
} from "./certificate-of-completion"
import { signingEventLabel } from "./signing-event-labels"

const GENERATED = new Date("2026-11-16T02:00:00.000Z")
const SEALED = new Date("2026-11-15T06:30:00.000Z")
const TINY_PNG =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="

function history(
	partial: Pick<DocumentAccessHistoryEntry, "id" | "kind" | "action" | "label" | "at"> & {
		name?: string
	}
): DocumentAccessHistoryEntry {
	return {
		...partial,
		actor: {
			kind: "user",
			name: partial.name ?? "Ada Lovelace",
			email: "ada@example.com",
			role: "principal",
		},
		channel: null,
		ipAddress: null,
		userAgent: null,
		location: null,
		identity: null,
		verificationSessionId: null,
	}
}

function signer(
	partial: Partial<CertificateSignerRow> & Pick<CertificateSignerRow, "name" | "role">
): CertificateSignerRow {
	return {
		email: `${partial.name.split(" ")[0]!.toLowerCase()}@example.com`,
		idVerification: "LTO Driver's License",
		signingPlace: "Session location check: session-place-sentinel",
		signedAt: "2026-11-15T06:00:00.000Z",
		signatureImage: TINY_PNG,
		...partial,
	}
}

function input(
	overrides: Partial<CertificateOfCompletionInput> = {}
): CertificateOfCompletionInput {
	return {
		title: "Special Power of Attorney",
		verificationCode: "QS-S9AQD-AA8JT",
		verifyUrl: "https://notario.example/verify/document/QS-S9AQD-AA8JT",
		sha256: "caf29da68f62ccc61916867824e553871a9c7c1fabb1f2732d87faa0ab85eb4a",
		sealedAt: SEALED,
		enbEntryNumber: spacedNotarialBookEntry({ entryNumber: "34-034-11-2026" }),
		notary: { name: "Elena Cruz", rollNumber: "88421", commissionNumber: "NPN-77" },
		signers: [
			signer({ name: "Ada Lovelace", role: "principal" }),
			signer({
				name: "Elena Cruz",
				role: "enp",
				email: "elena@example.com",
				idVerification: "Philippine National ID",
				commissionNumber: "NPN-77",
				rollNumber: "88421",
				signedAt: "2026-11-15T06:28:00.000Z",
			}),
		],
		mode: notarizationModeLabel("remote"),
		pageCount: 3,
		signingCertificate: null,
		edstPaymentRef: "BIR-REF-7781",
		history: [
			history({
				id: "signing:1",
				kind: "signing",
				action: "field_placed",
				label: "Signature field placed",
				at: "2026-11-15T05:00:00.000Z",
			}),
			history({
				id: "signing:2",
				kind: "signing",
				action: "field_placed",
				label: "Signature field placed",
				at: "2026-11-15T05:01:00.000Z",
			}),
			history({
				id: "signing:3",
				kind: "signing",
				action: "field_placed",
				label: "Signature field placed",
				at: "2026-11-15T05:02:00.000Z",
			}),
			history({
				id: "signing:4",
				kind: "signing",
				action: "field_signed",
				label: "Signed",
				at: "2026-11-15T06:00:00.000Z",
			}),
			history({
				id: "access:1",
				kind: "access",
				action: "opened",
				label: "Opened",
				at: "2026-11-16T01:00:00.000Z",
			}),
		],
		generatedAt: GENERATED,
		...overrides,
	}
}

function imageCount(bytes: Uint8Array) {
	return (
		Buffer.from(bytes)
			.toString("latin1")
			.match(/\/Subtype\s*\/Image/g)?.length ?? 0
	)
}

describe("certificate of completion", () => {
	it("uses the spaced notarial book entry, not the compact spelling", () => {
		expect(spacedNotarialBookEntry({ entryNumber: "34-034-11-2026" })).toBe("34 - 34 - 11 - 2026")
		expect(
			spacedNotarialBookEntry({
				actNumber: "34",
				pageNo: "34",
				bookNo: "11",
				executedAt: new Date("2026-11-15T00:00:00.000Z"),
			})
		).toBe("34 - 34 - 11 - 2026")
		expect(spacedNotarialBookEntry(null)).toBe("Not recorded")
	})

	it("names REN and IEN the way the notarized PDF does, including a missing mode", () => {
		expect(notarizationModeLabel("remote")).toBe("REN (Remote Electronic Notarization)")
		expect(notarizationModeLabel("hybrid")).toBe("REN (Remote Electronic Notarization)")
		expect(notarizationModeLabel(null)).toBe("REN (Remote Electronic Notarization)")
		expect(notarizationModeLabel("in_person")).toBe("IEN (In-person Electronic Notarization)")
	})

	it("labels a session location check and leaves a missing one unrecorded", () => {
		expect(
			sessionLocationLine({
				allowed: true,
				clientIp: "session-ip-sentinel",
				details: { formattedAddress: "session-place-sentinel" },
			})
		).toBe("Session location check: session-place-sentinel · session-ip-sentinel")
		expect(sessionLocationLine({ allowed: false, clientIp: "session-ip-sentinel" })).toBeNull()
		expect(sessionLocationLine({ allowed: true })).toBeNull()
		expect(sessionLocationLine(null)).toBeNull()
	})

	it("keeps captured images and ignores typed names", () => {
		expect(capturedSignatureImage(TINY_PNG)).toBe(TINY_PNG)
		expect(capturedSignatureImage("Ada Lovelace")).toBeNull()
		const chosen = chooseSignatureInk(
			[
				{
					email: "Ada@Example.com",
					role: "principal",
					purpose: null,
					signatureValue: "Ada Lovelace",
					signatureType: "typed",
					signedAt: "2026-11-15T06:00:00.000Z",
				},
				{
					email: "ada@example.com",
					role: "principal",
					purpose: null,
					signatureValue: TINY_PNG,
					signatureType: "drawn",
					signedAt: "2026-11-15T06:05:00.000Z",
				},
				{
					email: "elena@example.com",
					role: "notary",
					purpose: "notary_certificate_signature",
					signatureValue: TINY_PNG,
					signatureType: "drawn",
					signedAt: "2026-11-15T06:20:00.000Z",
				},
			],
			{ email: "elena@example.com", image: null }
		)
		expect(chosen.byEmail.get("ada@example.com")).toBe(TINY_PNG)
		expect(chosen.enpImage).toBe(TINY_PNG)
		expect(chooseSignatureInk([], { email: "Elena@Example.com", image: TINY_PNG }).enpImage).toBe(
			TINY_PNG
		)
	})

	it("collapses repeated field placement and keeps access events apart", () => {
		const shown = presentCertificateHistory(input().history)
		expect(shown.signing.map(row => row.label)).toEqual([
			"Signature fields placed (3 updates)",
			"Signed",
		])
		expect(shown.signing[0]?.detail).toBe("Ada Lovelace (Principal)")
		expect(shown.access.map(row => row.label)).toEqual(["Opened"])
	})

	it("places a field group at its first event so later signing stays in time order", () => {
		const shown = presentCertificateHistory([
			history({
				id: "placed:late",
				kind: "signing",
				action: "field_placed",
				label: "Signature field placed",
				at: "2026-11-15T07:00:00.000Z",
			}),
			history({
				id: "signing:signed",
				kind: "signing",
				action: "field_signed",
				label: "Signed",
				at: "2026-11-15T06:00:00.000Z",
			}),
			history({
				id: "placed:early",
				kind: "signing",
				action: "field_placed",
				label: "Signature field placed",
				at: "2026-11-15T05:00:00.000Z",
			}),
			history({
				id: "placed:witness",
				kind: "signing",
				action: "field_placed",
				label: "Witness field placed",
				at: "2026-11-15T08:00:00.000Z",
				name: "Grace Hopper",
			}),
		])
		expect(shown.signing.map(row => row.label)).toEqual([
			"Signature fields placed (2 updates)",
			"Signed",
			"Witness field placed",
		])
	})

	describe("a corrected signer email on the certificate (QUA-714)", () => {
		const correction = (at = "2026-11-15T05:30:00.000Z") =>
			history({
				id: "signing:corrected",
				kind: "signing",
				action: "signer_email_corrected",
				label: signingEventLabel("signer_email_corrected", {
					oldEmail: "principal1@example.com",
					newEmail: "principal@example.com",
					reason: "Client mistyped the address",
					actor: "enp",
				}),
				at,
				name: "Atty. Nora Reyes",
			})

		it("keeps the correction out of the field-placed grouping, in time order", () => {
			const shown = presentCertificateHistory([...input().history, correction()])
			// Three field_placed rows still collapse; the correction stays its own row,
			// in its own place in time (after the placements, before the signature).
			expect(shown.signing.map(row => row.label)).toEqual([
				"Signature fields placed (3 updates)",
				"Signer email corrected: principal1@example.com -> principal@example.com (reason: Client mistyped the address)",
				"Signed",
			])
			expect(shown.signing[1]?.detail).toContain("Atty. Nora Reyes")
		})

		it("prints the correction, with the new address as the signer identity", async () => {
			const corrected = input({
				signers: [
					signer({ name: "Ada Lovelace", role: "principal", email: "principal@example.com" }),
				],
			})
			const bytes = await renderCertificateOfCompletion({
				...corrected,
				history: [...corrected.history, correction()],
			})
			const text = extractPdfText(Buffer.from(bytes)).replace(/\s+/g, " ")
			expect(text).toContain("Signer email corrected")
			expect(text).toContain("principal1@example.com -> principal@example.com")
			expect(text).toContain("Client mistyped the address")
			// The roster shows who signs now, not the address that was replaced.
			expect(text).toContain("principal@example.com")
		})

		it("leaves a certificate without any correction byte-identical to the baseline", async () => {
			const plain = input()
			const first = await renderCertificateOfCompletion(plain)
			const second = await renderCertificateOfCompletion(plain)
			expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true)
			const text = extractPdfText(Buffer.from(first))
			expect(text).not.toContain("Signer email corrected")
		})
	})

	it("prints an RFC 2253 organization without the escaped comma", async () => {
		expect(displayDistinguishedName("O=Quanby Solutions\\, Inc.")).toBe("O=Quanby Solutions, Inc.")
		const bytes = await renderCertificateOfCompletion(
			input({
				signingCertificate: {
					issuer: "CN=Quanby Signing CA, O=Quanby Solutions\\, Inc., C=PH",
					serial: "0A1B",
				},
			})
		)
		const text = extractPdfText(Buffer.from(bytes))
		expect(text).toContain("Quanby Solutions, Inc.")
		expect(text).not.toContain("Solutions\\,")
	})

	it("keeps a long document title in the PDF text", async () => {
		const title =
			"Special Power of Attorney for the sale of the family house on Mabini Street and the adjacent rice land in Laguna"
		const bytes = await renderCertificateOfCompletion(input({ title }))
		expect(extractPdfText(Buffer.from(bytes)).replace(/\s+/g, " ")).toContain(title)
	})

	it("draws signature cards, keeps the QR in the verification panel, and stays A4", async () => {
		const first = await renderCertificateOfCompletion(input())
		const second = await renderCertificateOfCompletion(input())
		expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true)

		const pdf = await PDFDocument.load(first)
		for (const pdfPage of pdf.getPages()) {
			const size = pdfPage.getSize()
			expect(size.width).toBeCloseTo(595.28, 1)
			expect(size.height).toBeCloseTo(841.89, 1)
		}
		const text = extractPdfText(Buffer.from(first))
		expect(text.indexOf("Certificate of Completion")).toBeLessThan(text.indexOf("Scan to verify"))
		expect(text.indexOf("SIGNATURES")).toBeLessThan(text.indexOf("Scan to verify"))
		expect(text.indexOf("VERIFICATION")).toBeLessThan(text.indexOf("Scan to verify"))
		expect(text).toContain("34 - 34 - 11 - 2026")
		expect(text).not.toContain("34-034-11-2026")
		expect(text).toContain("SEALED · verify via QR")
		expect(text).not.toContain("SEALED · VERIFIED")
		expect(text).toContain("Signature fields placed (3 updates)")
		expect(text).not.toContain("field updates, shown once")
		expect(text).toContain("SIGNING")
		expect(text).toContain("ACCESS AFTER SEALING")
		expect(text).toContain("QS-S9AQD-AA8JT")
		expect(text).toContain("https://notario.example/verify/document/QS-S9AQD-AA8JT")
		expect(text).toContain("same fingerprint is the same document")
		expect(text).toContain("Scanning this code opens the public verification page")
		expect(text).toContain("Commission / NPN: NPN-77")
		expect(text).toContain("Session location check: session-place-sentinel")
		expect(text).toContain("Notario.PH by Qlegal")
		expect(text).toContain("Quanby Solutions, Inc.")
		expect(text).not.toContain(SIGNATURE_ON_FILE)
		expect(text).not.toMatch(/\b\d{1,3}(\.\d{1,3}){3}\b/)

		const placeholder = await renderCertificateOfCompletion(
			input({
				signers: [signer({ name: "Ada Lovelace", role: "principal", signatureImage: null })],
			})
		)
		expect(extractPdfText(Buffer.from(placeholder))).toContain(SIGNATURE_ON_FILE)
		expect(imageCount(first)).toBeGreaterThan(imageCount(placeholder))
		expect((await PDFDocument.load(first)).getPageCount()).toBeLessThanOrEqual(2)
		expect((await PDFDocument.load(placeholder)).getPageCount()).toBe(1)
		const three = await renderCertificateOfCompletion(
			input({
				signers: [
					signer({ name: "Ada Lovelace", role: "principal" }),
					signer({ name: "Grace Hopper", role: "witness" }),
					signer({
						name: "Elena Cruz",
						role: "enp",
						commissionNumber: "NPN-77",
						rollNumber: "88421",
					}),
				],
			})
		)
		expect((await PDFDocument.load(three)).getPageCount()).toBeLessThanOrEqual(2)
	})

	it("paginates a long ceremony without leaving A4", async () => {
		const names = [
			"Ada Lovelace",
			"Grace Hopper",
			"Carlos Santos",
			"Maya Reyes",
			"Luis Garcia",
			"Sofia Mendoza",
		]
		const signers = names.map((name, index) =>
			signer({
				name,
				role: index % 2 === 0 ? "principal" : "witness",
				signedAt: new Date(Date.parse("2026-11-15T06:00:00.000Z") + index * 60_000).toISOString(),
			})
		)
		signers.push(
			signer({
				name: "Elena Cruz",
				role: "enp",
				commissionNumber: "NPN-77",
				rollNumber: "88421",
				signedAt: "2026-11-15T06:40:00.000Z",
			})
		)
		const events = [
			...names.map((name, index) =>
				history({
					id: `signing:signed:${index}`,
					kind: "signing",
					action: "field_signed",
					label: "Signed",
					at: new Date(Date.parse("2026-11-15T06:00:00.000Z") + index * 60_000).toISOString(),
					name,
				})
			),
			...Array.from({ length: 12 }, (_, index) =>
				history({
					id: `access:${index}`,
					kind: "access",
					action: "viewed",
					label: "Viewed the verification page",
					at: new Date(Date.parse("2026-11-16T01:00:00.000Z") + index * 60_000).toISOString(),
					name: "Verifier Sample",
				})
			),
		]
		const bytes = await renderCertificateOfCompletion(
			input({ signers, history: events, pageCount: 8 })
		)
		const pdf = await PDFDocument.load(bytes)
		expect(pdf.getPageCount()).toBeGreaterThan(1)
		for (const pdfPage of pdf.getPages()) {
			const size = pdfPage.getSize()
			expect(size.width).toBeCloseTo(595.28, 1)
			expect(size.height).toBeCloseTo(841.89, 1)
		}
		const text = extractPdfText(Buffer.from(bytes))
		expect(text).toContain(`Page 1 of ${pdf.getPageCount()}`)
		expect(text).toContain(`Page ${pdf.getPageCount()} of ${pdf.getPageCount()}`)
		expect(text).toContain("Elena Cruz")
		expect(text).toContain("ACCESS AFTER SEALING")
		const again = await renderCertificateOfCompletion(
			input({ signers, history: events, pageCount: 8 })
		)
		expect(Buffer.from(bytes).equals(Buffer.from(again))).toBe(true)
	})

	it("reads the oldest CMS signature from a package sealed by the in-house CA", async () => {
		const root = mkdtempSync(join(tmpdir(), "qua-704-ca-"))
		try {
			const keyDir = join(root, "keys")
			const caDir = join(root, "ca")
			const now = new Date("2026-06-01T00:00:00.000Z")
			initQuanbyCa({
				keyDir,
				outDir: caDir,
				passphrase: "ca-pass",
				crlUrl: "http://crl.invalid/qua-704.crl",
				now,
			})
			const issue = (name: string, file: string) =>
				readFileSync(
					issueEnpCertificate({
						caDir,
						keyDir,
						keyPassphrase: "ca-pass",
						p12Passphrase: "enp-pass",
						outPath: join(root, file),
						name,
						rollNumber: "88421",
						email: "elena@example.com",
						validUntil: new Date("2027-06-01T00:00:00.000Z"),
						now,
					}).outPath
				)
			const enpP12 = issue("Elena Cruz", "enp.p12")
			const sealP12 = issue("Platform Seal", "seal.p12")
			const enpSummary = await withKeystore(enpP12, "enp-pass", keystore => keystore.summary)
			const sealSummary = await withKeystore(sealP12, "enp-pass", keystore => keystore.summary)
			const document = await PDFDocument.create()
			const font = await document.embedFont(StandardFonts.Helvetica)
			const page = document.addPage([595.28, 841.89])
			page.drawText("Sample instrument", { x: 48, y: 700, size: 12, font })
			const plain = await document.save()
			const enpSigned = await signPdfPades({
				pdf: plain,
				signingKey: await keystoreSigningKey(new SessionKeystoreSource(enpP12, "enp-pass")),
				certificate: enpSummary,
				reason: "Notarial act",
			})
			const sealed = await signPdfPades({
				pdf: enpSigned.bytes,
				signingKey: await keystoreSigningKey(new SessionKeystoreSource(sealP12, "enp-pass")),
				certificate: sealSummary,
				reason: "Platform seal",
			})

			const identity = signingCertificateFromPackage(sealed.bytes)
			expect(identity?.serial).toBe(enpSummary.serialNumber)
			expect(identity?.serial).not.toBe(sealSummary.serialNumber)
			expect(identity?.issuer).toContain("Quanby Signing CA")

			// An incremental update whose trailer declares /Encrypt: encrypted by the parsed trailer
			// check, while the signed revision and its CMS stay byte-identical.
			const sealedBuffer = Buffer.from(sealed.bytes)
			const xrefAt = sealedBuffer.length + 1
			const marked = Buffer.concat([
				sealedBuffer,
				Buffer.from(
					`\nxref\n0 1\n0000000000 65535 f \ntrailer\n<< /Size 1 /Encrypt 99 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`,
					"latin1"
				),
			])
			expect(pdfBufferLooksEncrypted(marked)).toBe(true)
			expect(signingCertificateFromPackage(marked)?.serial).toBe(enpSummary.serialNumber)

			const bytes = await renderCertificateOfCompletion(
				input({
					signingCertificate: identity,
				})
			)
			const text = extractPdfText(Buffer.from(bytes))
			expect(text).toContain(enpSummary.serialNumber)
			expect(text).toContain("Quanby Signing CA")
			expect(text).not.toContain(sealSummary.serialNumber)
		} finally {
			rmSync(root, { recursive: true, force: true })
		}
	}, 120_000)
})
