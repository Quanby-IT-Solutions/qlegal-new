import { PDFDocument, StandardFonts } from "pdf-lib"

import { loadNotarialAssets } from "./assets.js"
import {
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	certificateIsPrefilled,
	certificateLayoutFor,
} from "./certificate-layout.js"
import { certificateNotarialRegistryId, resolvedCertificateValues } from "./certificate-values.js"
import { NotarialRenderError } from "./errors.js"
import { embedNotarialFont } from "./font-provider.js"
import { embedKnown, redrawNotarialSealCards, renderNotarialFrame } from "./render-frame.js"
import { embedSeal, embedSignature, type JuratSnapshot } from "./render-jurat.js"
import { resolveCertificatePage } from "./resolve-certificate.js"
import { stampVerification } from "./stamp-verification.js"
import { formatVerificationCode } from "./verification-code.js"

/**
 * Seal a COMPOSED jurat: resolve its certificate in place, then frame.
 *
 * ## The difference from `compose-notarized-pdf.ts`
 *
 * That one APPENDS a certificate rendered from the snapshot, which is the only
 * thing it can do for a document whose stored bytes have no certificate in
 * them (a legacy jurat). This one does not add a page at all. The certificate
 * is already the last page of the merged bytes — it was composed in at
 * registration, the content hash covers it, and the affiants signed a document
 * that included it — so notarization paints the real values into the pending
 * boxes it already has.
 *
 * That ordering is the whole point of NI6, and it is also why this cannot be a
 * flag on the other composer. Appending would produce a document with TWO
 * certificates; regenerating the page would discard any user field a signer
 * placed on it, which is exactly the thing composition made possible.
 *
 * ## What is left untouched
 *
 * Every page's existing content, including the signatures `mergeSignatures`
 * has already drawn — the notary's own ink among them is NOT drawn by the
 * merge (it is purpose-filtered out, see `loadSignatures`) precisely so that
 * the resolver can place it in the layout's slot instead of wherever the field
 * row says.
 *
 * `certificatePages` is the document's own `certificate_page_count`, passed
 * through rather than recomputed: the frame uses it to skip the seal card on
 * the certificate pages, which already carry a full notary block.
 */
export async function composeResolvedNotarizedPdf(input: {
	/** Source PDF — certificate included — with captured signatures merged in. */
	merged: Uint8Array
	snapshot: JuratSnapshot
	/** Canonical code, generated before this function runs. */
	code: string
	/** Absolute verification page, without the code. e.g. `https://host/verify`. */
	verifyBaseUrl: string
	/** Trailing pages of the stored file that are the certificate. */
	certificatePages: number
	/**
	 * The layout that composed it, from `documents.certificate_layout_version`.
	 *
	 * Null reads as v1 — the column was added after v1 had already composed
	 * documents, so a row that predates it carries v1's boxes in its bytes.
	 */
	layoutVersion: number | null
	/**
	 * Affiants the table was drawn for, from
	 * `documents.certificate_signer_count`.
	 *
	 * Null for anything composed before v4, whose geometry does not read it.
	 * For a v4 document this is half of what decides where the white-outs land.
	 */
	signerCount: number | null
	/** `documents.notarial_layout`. Sizes and words a v7 clause; v1-v6 ignore it. */
	notarialLayout?: string | null
	/** `documents.certificate_parcel_count`, for a land acknowledgment. */
	parcelCount?: number | null
	/**
	 * `registration` repaints the seal cards baked at upload and adds the
	 * verification text line. `qsign-reference` leaves content pages untouched
	 * so the caller can stamp the reference header and footer, which replaces
	 * that text line.
	 */
	pageFrame?: "registration" | "qsign-reference"
}): Promise<{ bytes: Buffer; pageCount: number }> {
	if (input.certificatePages <= 0) {
		throw new NotarialRenderError(
			"This document has no composed certificate to resolve; it must be notarized by appending one."
		)
	}

	const pdf = await PDFDocument.load(input.merged)
	const assets = loadNotarialAssets()
	const formatted = formatVerificationCode(input.code)
	const verifyUrl = `${input.verifyBaseUrl.replace(/\/$/, "")}/${formatted}`

	const pages = pdf.getPages()
	// The certificate is the trailing pages, so its first page is this one.
	// A document whose page count no longer reaches the certificate cannot be
	// resolved, and refusing is the only safe answer: painting the layout's
	// rects onto a content page would white out the affiant's own document.
	const certificateIndex = pages.length - input.certificatePages
	const page = pages[certificateIndex]
	if (!page) {
		throw new NotarialRenderError(
			`This document has ${pages.length} page(s), too few for a ${input.certificatePages}-page certificate.`
		)
	}

	// The DOCUMENT's layout, not the current one. This is the single place the
	// version choice has teeth: the overlay's white-outs land where this says
	// they do, on bytes that were hashed and CAdES-sealed months ago.
	const layout = certificateLayoutFor(
		{
			certificateLayoutVersion: input.layoutVersion,
			certificateSignerCount: input.signerCount,
			notarialLayout: input.notarialLayout ?? null,
		},
		certificateNotarialRegistryId(input.snapshot.notarialRegistryId)
			? { notarialRegistryId: true }
			: undefined
	)
	// v3 bakes the logos and the page labels at REGISTRATION, so this pass must
	// not draw them again — see `redrawNotarialSealCards`. Embedding the logos
	// regardless would put a second pair of image XObjects in every sealed copy
	// for nothing.
	const prefilled = certificateIsPrefilled(layout.version)

	const seal = await embedSeal(pdf, input.snapshot.sealImage)
	const supremeCourtSeal =
		layout.electronicSeal || layout.version === CERTIFICATE_REFERENCE_LAYOUT_VERSION
			? await pdf.embedPng(assets.supremeCourtSeal)
			: null
	// The notary's ink. Already validated at signing and re-checked before the
	// ENB number was taken, so a failure here is a genuine Phase B render
	// failure and keeps the pending record, as every Phase B failure does.
	const signature = await embedSignature(pdf, input.snapshot.notary.signatureDataUrl)

	resolveCertificatePage(
		page,
		{
			...resolvedCertificateValues(input.snapshot, { verifyUrl, layout }),
			// Same facts composition printed: the whole file, certificate included.
			clauseFacts: {
				totalPages: pages.length,
				parcels: input.parcelCount ?? 1,
				// The count the certificate was composed for, so the act keeps the
				// singular/plural wording composition printed.
				signerCount: input.signerCount ?? input.snapshot.signers.length,
			},
		},
		// All four faces: v5 sets most of the certificate in Times, and an
		// overlay that could only draw Helvetica would redraw every value in
		// the wrong typeface over a page composed in the right one.
		{
			regular: await embedNotarialFont(pdf, StandardFonts.Helvetica),
			bold: await embedNotarialFont(pdf, StandardFonts.HelveticaBold),
			serifRegular: await embedNotarialFont(pdf, StandardFonts.TimesRoman),
			serifBold: await embedNotarialFont(pdf, StandardFonts.TimesRomanBold),
		},
		{ seal, signature, supremeCourtSeal },
		layout
	)

	const frame = {
		notary: {
			name: input.snapshot.notary.name,
			rollNumber: input.snapshot.notary.rollNumber,
		},
		sealImage: input.snapshot.sealImage,
		verifyUrl,
		totalPages: pdf.getPageCount(),
		certificatePages: input.certificatePages,
		layoutVersion: input.layoutVersion,
	}

	// The qsign package stamps the reference header and seal card itself, after
	// this resolve. Repainting here would put the Rule I seal on the uploaded
	// pages, which the reference does not show.
	if (input.pageFrame !== "qsign-reference") {
		if (prefilled) {
			// Only the seal cards' contents, and they are repainted unconditionally:
			// registration may have drawn nothing there (an unclaimed jurat), or may
			// have drawn a name and a commission seal that the notary has since
			// changed, and in both cases the sealed document must show the frozen
			// snapshot. The QR is the clearest case — until now it carried the
			// verification landing page, because no code existed to carry.
			await redrawNotarialSealCards(pdf, frame, { seal, signature })
		} else {
			const notarioLogo = await embedKnown(pdf, assets.notarioPhLogo, "NotarioPH logo")
			const quanbyLogo = await embedKnown(pdf, assets.quanbyLegalLogo, "Quanby Legal logo")
			await renderNotarialFrame(pdf, frame, { seal, signature, notarioLogo, quanbyLogo })
		}
	}

	const framed = Buffer.from(await pdf.save())
	if (input.pageFrame === "qsign-reference") {
		return { bytes: framed, pageCount: pdf.getPageCount() }
	}
	return stampVerification(framed, {
		code: input.code,
		verifyUrl: input.verifyBaseUrl,
		appendQrSheet: false,
		footerAlign: "left",
	})
}
