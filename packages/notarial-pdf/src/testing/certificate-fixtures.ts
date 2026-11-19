/**
 * Shared fixtures for the certificate layout specs (QUA-561). Fake people only:
 * no secrets, no storage. Not imported by production code.
 */

import { createHash } from "node:crypto"
import {
	decodePDFRawStream,
	PDFArray,
	PDFDocument,
	PDFRawStream,
	PDFStream,
	rgb,
	StandardFonts,
} from "pdf-lib"

import type { CertificateClauseKey, NotarialLayoutKey } from "@repo/qsign-contracts/jurat-layout"

import { certificateLayout } from "../certificate-layout.js"
import { certificateNotaryPrefill } from "../certificate-prefill.js"
import { certificateNotarialRegistryId } from "../certificate-values.js"
import { composeResolvedNotarizedPdf } from "../compose-resolved-notarized-pdf.js"
import { enpCommissionVerifyUrl, stampNotarialDocumentPages } from "../document-page-frame.js"
import {
	composeCertificateTemplate,
	type CertificatePrefill,
} from "../render-certificate-template.js"
import { type JuratSnapshot } from "../render-jurat.js"
import { type RenderedNotaryProfile } from "../render-model.js"

/** 1×1 PNG: enough for the seal and ink embeds; only the operators are pinned. */
export const PIXEL = Uint8Array.from(
	Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
		"base64"
	)
)
export const INK = `data:image/png;base64,${Buffer.from(PIXEL).toString("base64")}`

export const NOTARY = { name: "Ada Lovelace", rollNumber: "10001" }
export const VERIFY = "https://verify.example.test/doc"

export const PROFILE = {
	rollNumber: NOTARY.rollNumber,
	commissionNumber: "FAKE-01",
	commissionValidUntil: "2028-01-01",
	ptrNumber: "PTR-FAKE",
	ptrDate: "2026-01-01",
	ptrPlace: "Test City",
	ibpNumber: "IBP-FAKE",
	ibpDate: "2026-01-01",
	ibpChapter: "Test",
	enpEmail: "ada@example.test",
	businessAddress: "1 Fixture Street",
	mcleComplianceNumber: "MCLE-FAKE",
	mcleComplianceDate: "2026-01-01",
	ulasCompliance: null,
	defaultMode: "REN",
	sealImagePath: null,
} satisfies RenderedNotaryProfile

export function prefill(signers: string[]): CertificatePrefill {
	return {
		notary: certificateNotaryPrefill({ name: NOTARY.name, profile: PROFILE }),
		seal: null,
		verifyBaseUrl: VERIFY,
		signers,
		edstLabel: "eDST PAID",
		edstReference: null,
		edstDetails: ["PHP 0.00", "FAKE-REF", "01.Jan.2026 08.00", "FAKE", "Affidavit"],
		enbEntry: "1 - 1 - 1 - 2026",
		swornDate: "1st day of January, 2026",
		clauseFacts: { totalPages: 2, parcels: 1 },
		signedStamp: "Digitally signed on 1 January 2026 / 08:00:00 (UTC+8:00)",
		ipLocation: "IP Geolocation: Fixture City",
		signerDetails: signers.map(name => ({
			name,
			identity: "Fixture ID No. FAKE-100",
			issuance: "1 January 2020 | Test City",
		})),
	}
}

export function sha(text: string): string {
	return createHash("sha256").update(text).digest("hex").slice(0, 16)
}

/** One page's decoded content stream, all of its content streams joined. */
export function decodedPageContent(pdf: PDFDocument, index: number): string {
	const page = pdf.getPage(index)
	const contents = page.node.Contents()
	const streams: PDFStream[] =
		contents instanceof PDFArray
			? contents.asArray().map(ref => pdf.context.lookup(ref, PDFStream))
			: contents
				? [contents]
				: []
	return streams
		.map(stream =>
			Buffer.from(
				stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : stream.getContents()
			).toString("latin1")
		)
		.join("\n")
}

/** Every page's decoded content stream and MediaBox, hashed. Metadata-free. */
export async function pageFingerprints(bytes: Uint8Array): Promise<string[]> {
	const pdf = await PDFDocument.load(bytes, { updateMetadata: false })
	return pdf.getPages().map((page, index) => {
		const { width, height } = page.getSize()
		return `${width}x${height}:${sha(decodedPageContent(pdf, index))}`
	})
}

export async function composeFrozen(
	version: number,
	clause: CertificateClauseKey,
	signers: string[],
	frame: boolean,
	extra: Partial<CertificatePrefill> = {}
) {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	pdf.addPage([595, 842]).drawText("Body 1", { x: 72, y: 400, size: 12, font, color: rgb(0, 0, 0) })
	const notarialRegistryId = certificateNotarialRegistryId(extra.notarialRegistryId)
	const layout = certificateLayout(
		version,
		signers.length,
		clause,
		notarialRegistryId ? { notarialRegistryId: true } : undefined
	)
	const certificatePages = await composeCertificateTemplate(pdf, layout, {
		...prefill(signers),
		...extra,
	})
	if (frame) {
		await stampNotarialDocumentPages(pdf, {
			layoutVersion: version,
			notary: NOTARY,
			commissionUrl: enpCommissionVerifyUrl(VERIFY, PROFILE.commissionNumber, NOTARY.rollNumber),
			totalPages: pdf.getPageCount(),
			certificatePages,
		})
	}
	return { bytes: await pdf.save({ useObjectStreams: false }), certificatePages, layout }
}

export const SNAPSHOT: JuratSnapshot = {
	notary: { name: NOTARY.name, ...PROFILE, signatureDataUrl: INK },
	signers: [
		{
			name: "Grace Hopper",
			idType: "Fixture ID",
			idNumber: "FAKE-100",
			idIssuedOn: "2020-01-01",
			idIssuedPlace: "Test City",
		},
	],
	notarizedAt: new Date("2026-01-01T00:00:00Z"),
	ipLocation: "Fixture City",
	mode: "REN",
	edstStatus: "PAID",
	edstReference: null,
	enb: { docNo: 1, pageNo: 1, month: 1, seriesYear: 2026 },
	verifyUrl: "",
	sealImage: PIXEL,
}

/**
 * One format per clause the code supports, each with a fake signer count that
 * exercises the act. The keys are real `NOTARIAL_LAYOUTS` formats.
 */
export const ACT_FIXTURES: ReadonlyArray<{
	clause: CertificateClauseKey
	key: NotarialLayoutKey
	title: string
	/** A phrase only this act's own wording prints. */
	signature: string
}> = [
	{ clause: "JURAT", key: "AFFIDAVIT_JURAT", title: "JURAT", signature: "SUBSCRIBED AND SWORN" },
	{
		clause: "ACKNOWLEDGMENT",
		key: "DEED_OF_SALE_ACKNOWLEDGMENT",
		title: "ACKNOWLEDGMENT",
		// Both the plural ("their free act…") and the one-signer ("the affiant's free act…") wording.
		signature: "free act and voluntary deed",
	},
	{
		clause: "ACKNOWLEDGMENT_LAND",
		key: "LAND_CONTRACT_ACKNOWLEDGMENT",
		title: "ACKNOWLEDGMENT",
		signature: "of land.",
	},
	{
		clause: "OATH_AFFIRMATION",
		key: "OATH_AFFIRMATION",
		title: "AFFIRMATION OR OATH",
		signature: "declared under oath (or affirmation)",
	},
	{
		clause: "SIGNATURE_WITNESSING",
		key: "SIGNATURE_WITNESSING",
		title: "SIGNATURE WITNESSING",
		signature: "signed the foregoing electronic document in my full view",
	},
	{
		clause: "COPY_CERTIFICATION",
		key: "COPY_CERTIFICATION",
		title: "CERTIFICATION OF TRUE COPY",
		signature: "true, exact, complete and unaltered copy",
	},
]

/** Compose a certificate and resolve it with the fake snapshot, as the act does. */
export async function composeAndResolve(
	clause: CertificateClauseKey,
	key: NotarialLayoutKey,
	signers: string[] = ["Grace Hopper"],
	version = 11,
	extra: Partial<CertificatePrefill> = {}
) {
	const composed = await composeFrozen(version, clause, signers, true, extra)
	const resolved = await composeResolvedNotarizedPdf({
		merged: composed.bytes,
		snapshot: {
			...SNAPSHOT,
			edstAmount: "PHP 0.00",
			edstReference: "FAKE-REF",
			edstPaidAt: new Date("2026-01-01T00:00:00Z"),
			edstDsCode: "FAKE",
			edstDocType: "Affidavit",
			...(certificateNotarialRegistryId(extra.notarialRegistryId)
				? { notarialRegistryId: certificateNotarialRegistryId(extra.notarialRegistryId) }
				: {}),
		},
		code: "7F3KM9D2BX",
		verifyBaseUrl: VERIFY,
		certificatePages: composed.certificatePages,
		layoutVersion: version,
		signerCount: signers.length,
		notarialLayout: key,
		pageFrame: "qsign-reference",
		parcelCount: 2,
	})
	return { composed, resolved }
}
