import {
	rgb,
	setWordSpacing,
	StandardFonts,
	type PDFDocument,
	type PDFFont,
	type PDFImage,
	type PDFPage,
} from "pdf-lib"

import {
	certificateClause,
	certificateClauseSections,
	type CertificateClauseKey,
} from "@repo/qsign-contracts/jurat-layout"

import { loadNotarialAssets } from "./assets.js"
import {
	CERTIFICATE_DETAIL_LABELS,
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	CERTIFICATE_SIGNER_COLUMNS_V2,
	CERTIFICATE_V2,
	CERTIFICATE_V4,
	CERTIFICATE_V5,
	CERTIFICATE_V6,
	CERTIFICATE_V7,
	CERTIFICATE_V8,
	certificateIsPrefilled,
	certificateLayout,
	certificatePageHasHeader,
	certificateStyle,
	type BlockStyle,
	type CertificateLayout,
	type CertificateStyle,
	type Rect,
} from "./certificate-layout.js"
import { type CertificateNotaryPrefill } from "./certificate-prefill.js"
import {
	assertNotaryTextFitsV11,
	drawCertificateChromeV11,
	drawCertificateQrsV11,
	drawCertificateValuesV11,
	drawMarginSignatureStripV11,
	inCertificateBody,
	type MarginSignatureLabel,
} from "./certificate-v11-render.js"
import {
	drawReferenceScPortals,
	enpCommissionVerifyUrl,
	referenceHeaderLayout,
} from "./document-page-frame.js"
import { drawPendingField, type PendingFieldFonts, type PendingFieldText } from "./pending-field.js"
import { embedNotarialLogos, layoutNotarialFrame } from "./render-frame.js"
import { sanitizeWinAnsi } from "./render-jurat.js"
import {
	drawCertificateActValues,
	drawNotaryBlockValues,
	stackNotaryDetailRows,
} from "./resolve-certificate.js"
import { assertRuleISealText } from "./rule-i-seal.js"
import { drawQrCode } from "./stamp-verification.js"

const INK = rgb(0.08, 0.09, 0.11)
const RULE = rgb(0.35, 0.37, 0.4)
const HEADER_FILL = rgb(0.93, 0.94, 0.95)

const SC_PORTALS_URL = "https://sc.judiciary.gov.ph/accredited-enp-verification-portals"
const SC_PORTALS_LABEL = "SC Microsite Page showing the ENP Verification Portals"

/**
 * What each pending box on the composed certificate says.
 *
 * Every label names WHAT appears; every caption names the ACTION that fills
 * it. The two audiences are different and the captions say so: a signer's
 * identity cells fill at SIGNING, by that person, and everything else fills
 * at NOTARIZATION, by the notary. Getting those the wrong way round would
 * tell an affiant that somebody else will present their ID.
 */
export const CERTIFICATE_PENDING_TEXT = {
	signature: { label: "Signature", caption: "signed at notarization" },
	notarySeal: { label: "Seal", caption: "affixed at notarization" },
	notaryIdentity: { label: "Notary", caption: "named at notarization" },
	notaryDetails: { label: "Commission details", caption: "recorded at notarization" },
	enb: { label: "ENB entry no.", caption: "assigned at notarization" },
	edst: { label: "eDST", caption: "recorded at notarization" },
	swornDate: { label: "Date", caption: "set at notarization" },
	signedStamp: { label: "Digital signature", caption: "applied at notarization" },
	ipLocation: { label: "IP geolocation", caption: "captured at notarization" },
	verifyQr: { label: "Verification", caption: "issued at notarization" },
	notaryQr: { label: "Verify", caption: "issued at notarization" },
	signerName: { label: "Name", caption: "provided at signing" },
	/** The roll number, inside the otherwise printed "Roll of Attorneys No." line. */
	notaryRoll: { label: "Roll no.", caption: "at notarization" },
	signerIdentity: { label: "Valid ID", caption: "provided at signing" },
	signerIssuance: { label: "Date & place", caption: "provided at signing" },
} as const satisfies Record<string, PendingFieldText>

const SWORN_LEAD = "SUBSCRIBED AND SWORN to before me through electronic means this"
const SWORN_TAIL =
	"in accordance with the Rules on Electronic Notarization, with the affiant showing the following competent evidence of identity."

const SIGNER_HEADERS = ["NAME OF SIGNERS", "VALID ID AND NUMBER", "DATE AND PLACE OF ISSUANCE"]

export type CertificateTemplateFonts = PendingFieldFonts & {
	times: PDFFont
	timesBold: PDFFont
}

async function loadFonts(pdf: PDFDocument): Promise<CertificateTemplateFonts> {
	const helvetica = await pdf.embedFont(StandardFonts.Helvetica)
	return {
		times: await pdf.embedFont(StandardFonts.TimesRoman),
		timesBold: await pdf.embedFont(StandardFonts.TimesRomanBold),
		helvetica,
		helveticaBold: await pdf.embedFont(StandardFonts.HelveticaBold),
		clean: value => sanitizeWinAnsi(value, helvetica),
	}
}

/**
 * Compose the notarial certificate into a document, at registration.
 *
 * ## What this is, and how it differs from `renderJuratPage`
 *
 * `renderJuratPage` renders a FINISHED certificate from a snapshot, and is
 * appended at notarization. It paginates: the signer table grows with the
 * signer list, so the page count and every y-coordinate depend on content
 * nobody knows at upload.
 *
 * This renders an UNFINISHED one, at registration, from no snapshot at all.
 * Its geometry comes from {@link certificateLayout} and is therefore fixed —
 * which is the whole point, because notarization has to find these boxes
 * again months later and paint over them exactly. Everything that is not
 * known at upload is drawn as a pending field rather than guessed:
 *
 *  - the notary and their commission details (frozen at the ACT, and a
 *    jurat can be registered unclaimed, with no notary at all yet);
 *  - the ENB entry, eDST, sworn date, IP and digital-signature stamp;
 *  - the verification QR symbols, whose code is chosen at the act;
 *  - every reserved identity row, filled by its signer at signing.
 *
 * The two renderers coexist on purpose. A document registered before this
 * existed has `certificate_page_count = 0` and keeps the append path for
 * ever: its stored bytes carry no certificate, and its content hash was taken
 * over those bytes.
 *
 * Returns the number of pages added, for `documents.certificate_page_count`.
 *
 * ## v3 and `prefill`
 *
 * v3 composes a page that already reads as the finished certificate — see
 * {@link certificateIsPrefilled}. `prefill` is what it prints: the initiator's
 * notary block, their embedded commission seal, and the verification landing
 * page both QR symbols point at until the act issues a code. A null `notary`
 * inside it is the UNCLAIMED jurat, and the notary-dependent areas come out
 * blank rather than chromed. Ignored outright by v1 and v2, whose whole design
 * is that they know none of it.
 */
export type CertificatePrefill = {
	/** The initiator's notary block, or null for an unclaimed jurat. */
	notary: CertificateNotaryPrefill | null
	/**
	 * Their commission seal, ALREADY embedded on `pdf`.
	 *
	 * Embedded by the caller, not here, because the registration-time frame
	 * draws the same seal on every content page and pdf-lib would otherwise
	 * store one image XObject per embed.
	 */
	seal: PDFImage | null
	/**
	 * The verification landing page, WITHOUT a code — `https://host/verify`.
	 *
	 * The document QR encodes this at composition; v11's seal QR uses the
	 * ENP commission URL when the notary credentials are present. A code does not exist until
	 * the act, and the alternatives were both worse than a scannable link to
	 * the portal: an empty square reads as a broken page, and a placeholder
	 * symbol encoding nothing is a QR that scans to nowhere. The act whites out
	 * both squares and redraws them with the coded URL.
	 */
	verifyBaseUrl: string
	/**
	 * The affiants' names, in printed order, captured at UPLOAD.
	 *
	 * The identity table draws EXACTLY this many rows when there is a notary —
	 * not the six the geometry reserves — so a two-affiant jurat looks like a
	 * two-affiant jurat rather than a form with four empty lines. The rects are
	 * unchanged: the layout still reserves six, the overlay still whites out
	 * six, and rows past the last signer are blank paper that erases to blank
	 * paper.
	 *
	 * Their ID and issuance cells stay empty. Nobody has presented an ID at
	 * upload, and the stored page can never change — those two reach a reader
	 * on the sealed copy, through the overlay.
	 */
	signers: string[]
	/** The eDST the uploader declared, already labelled. Empty draws nothing. */
	edstLabel: string
	edstReference: string | null
	/**
	 * The five detail lines a PAID declaration prints, in printed order.
	 *
	 * Empty for NOT_PAID and EXEMPT — which assert no payment, so there is
	 * nothing to print and the detail area stays blank paper under the rule —
	 * and empty on every layout before v6, which reserves no detail area at all.
	 * Built by `edstDetailLines`, the one function the act also calls.
	 */
	edstDetails: string[]
	/**
	 * The reserved register entry, `D - P - M - YYYY`.
	 *
	 * Empty on the blank path, which reserves nothing — see
	 * `NotarizationRecordService.reserveEntry`.
	 */
	enbEntry: string
	/**
	 * Live Notarial Registry ID. Kept on the input; the sealed PDF does not
	 * print it. v11 only; older layouts ignore it.
	 */
	notarialRegistryId?: string
	/** Composition date, in the sworn clause's own phrasing. */
	swornDate: string
	/**
	 * A v7 clause's page and parcel blanks. The page count includes the
	 * certificate page being composed. Ignored on v3-v6. `signerCount` picks
	 * the singular wording for one affiant; omitted, the printed rows decide.
	 */
	clauseFacts?: {
		totalPages: number
		parcels: number
		signerCount?: number
		/** Land acknowledgment: the text in the pages and parcels blanks. */
		pagesInWords?: string
		parcelsInWords?: string
	}
	/**
	 * QLegal host patch: the caption beside each left-margin signature slot,
	 * top to bottom. Read only by a layout with margin slots; absent captions
	 * read "Principal".
	 */
	marginSignatureLabels?: readonly MarginSignatureLabel[]
	/** `Digitally signed on …` and `IP Geolocation: …`, as of composition. */
	signedStamp: string
	ipLocation: string
	/**
	 * Host wording for this act. When set, it replaces Qsign's template title
	 * and body. When omitted, the layout's current clause is drawn.
	 */
	clauseOverride?: string
	/**
	 * Affiant rows including competent evidence. When omitted, only
	 * {@link signers} names are printed and the identity cells stay blank.
	 */
	signerDetails?: Array<{ name: string; identity: string; issuance: string }>
}

/**
 * NotarioPH at the top left, Quanby Legal at the top right.
 *
 * The same assets and the same band the per-page frame uses. The certificate
 * box starts below that band, so the logos do not move any other rectangle.
 * Official files only: `assets/notarial/notarioph-by-qlegal-logo.png` and
 * `assets/notarial/quanby-legal-logo.png`. Firm branding is a single UI logo
 * and is not this pair.
 */
async function drawCertificatePageHeader(
	pdf: PDFDocument,
	page: PDFPage,
	version: number
): Promise<void> {
	const reference = version === CERTIFICATE_REFERENCE_LAYOUT_VERSION
	const { notario, quanby } = await embedNotarialLogos(pdf, reference ? "reference" : "legacy")
	const { width, height } = page.getSize()
	const sizes = [
		{ width: notario.width, height: notario.height },
		{ width: quanby.width, height: quanby.height },
	] as const
	// v10 is frozen: its logos sit exactly where 4759584 drew them (the
	// legacy band). Only v11 uses the owner-reference band.
	const frame = reference
		? referenceHeaderLayout(width, height, sizes[0], sizes[1])
		: layoutNotarialFrame(width, height, sizes[0], sizes[1])
	page.drawImage(notario, frame.leftLogo)
	page.drawImage(quanby, frame.rightLogo)
}

export async function composeCertificateTemplate(
	pdf: PDFDocument,
	layout: CertificateLayout = certificateLayout(),
	prefill?: CertificatePrefill
): Promise<number> {
	if (layout.electronicSeal && prefill?.notary?.name) {
		assertRuleISealText({
			fullName: prefill.notary.name,
			rollNumber: prefill.notary.rollNumber,
		})
	}
	if (layout.version === CERTIFICATE_REFERENCE_LAYOUT_VERSION && prefill?.notary?.name) {
		assertNotaryTextFitsV11(
			{ fullName: prefill.notary.name, rollNumber: prefill.notary.rollNumber },
			layout
		)
	}
	const fonts = await loadFonts(pdf)
	const page = pdf.addPage([595, 842])
	// v10 paints the header into the band above the box. v9 and earlier do
	// not, so a document composed at v9 keeps the bytes it was composed with.
	if (certificatePageHasHeader(layout.version)) {
		await drawCertificatePageHeader(pdf, page, layout.version)
	}

	// v11 is the owner's reference page, drawn from its own measurements.
	if (layout.version === CERTIFICATE_REFERENCE_LAYOUT_VERSION) {
		await composeCertificateV11(pdf, page, fonts, layout, prefill ?? BLANK_PREFILL)
		return layout.pageCount
	}

	// v3: real values, blank lines, no pending chrome. Dispatched on the
	// layout's own version like the two below, and on the predicate rather than
	// on the number so a geometry-only v4 cannot inherit this branch by
	// accident.
	if (certificateIsPrefilled(layout.version)) {
		const courtSeal =
			layout.electronicSeal && prefill?.notary?.name
				? await pdf.embedPng(loadNotarialAssets().supremeCourtSeal)
				: null
		await drawCertificateV3(pdf, page, fonts, layout, prefill ?? BLANK_PREFILL, courtSeal)
		return layout.pageCount
	}

	// Two renderers, one per layout version, chosen by the layout itself rather
	// than by a flag the caller passes — the version IS the design, and a
	// mismatch between the rects and the chrome drawn around them is the one
	// failure neither is able to detect.
	//
	// v1's renderer is frozen with v1's geometry. A document composed against
	// it has these exact bytes, and the overlay has to find its boxes again
	// months later; re-styling it would change nothing about those documents
	// and everything about whether a re-run produces identical content.
	if (layout.version === 1) {
		drawSwornBlock(page, fonts, layout)
		drawSignerTable(page, fonts, layout)
		drawNotaryBlock(page, fonts, layout)
		drawDetails(page, fonts, layout)
		drawEnbColumn(page, fonts, layout)
		await drawScLink(pdf, page, fonts, layout)
		return layout.pageCount
	}

	drawSwornBlockV2(page, fonts, layout)
	drawSignerTableV2(page, fonts, layout)
	drawNotaryCardV2(page, fonts, layout)
	drawDetailsV2(page, fonts, layout)
	drawEnbColumnV2(page, fonts, layout)
	await drawScLink(pdf, page, fonts, layout)

	return layout.pageCount
}

/**
 * v11: chrome, then every value registration knows, then the two QR symbols
 * (both encode the verification landing page until the act issues a code).
 *
 * The values go through the same function the act uses, so the page a signer
 * is invited to and the sealed one differ only in what the act decides.
 */
async function composeCertificateV11(
	pdf: PDFDocument,
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	layout: CertificateLayout,
	prefill: CertificatePrefill
) {
	const faces = {
		times: fonts.times,
		timesBold: fonts.timesBold,
		helvetica: fonts.helvetica,
		helveticaBold: fonts.helveticaBold,
	}
	const courtSeal = await pdf.embedPng(loadNotarialAssets().supremeCourtSeal)
	// A scaled body (the land acknowledgment) is drawn under its `cm`; the
	// footer portals, the margin strip and the QR symbols are page space.
	inCertificateBody(page, layout, body => drawCertificateChromeV11(page, faces, body))
	await drawReferenceScPortals(pdf, page)
	inCertificateBody(page, layout, body =>
		drawCertificateValuesV11(page, faces, body, v11Values(body, prefill), courtSeal)
	)
	drawMarginSignatureStripV11(page, faces, layout, prefill.marginSignatureLabels)
	drawCertificateQrsV11(page, layout, prefill.verifyBaseUrl, {
		commissionUrl: prefill.notary
			? enpCommissionVerifyUrl(
					prefill.verifyBaseUrl,
					prefill.notary.commissionNumber ?? "",
					prefill.notary.rollNumber
				)
			: "",
	})
}

/** What composition prints into the body: every value registration knows. */
function v11Values(
	layout: CertificateLayout,
	prefill: CertificatePrefill
): Parameters<typeof drawCertificateValuesV11>[3] {
	return {
		enbEntry: prefill.enbEntry,
		...(prefill.notarialRegistryId ? { notarialRegistryId: prefill.notarialRegistryId } : {}),
		edstLabel: prefill.edstLabel,
		edstDetails: prefill.edstDetails,
		swornDate: prefill.swornDate,
		...(prefill.clauseFacts ? { clauseFacts: prefill.clauseFacts } : {}),
		...(prefill.clauseOverride ? { clauseOverride: prefill.clauseOverride } : {}),
		signedStamp: prefill.signedStamp,
		ipLocation: prefill.ipLocation,
		signerRows: Array.from({ length: layout.signerCapacity }, (_unused, index) => {
			const detailed = prefill.signerDetails?.[index]
			if (detailed) return detailed
			const name = prefill.notary ? prefill.signers[index] : undefined
			return name ? { name, identity: "", issuance: "" } : null
		}),
		notary: prefill.notary
			? {
					name: prefill.notary.name,
					rollLines: [
						`Roll of Attorneys No. ${prefill.notary.rollNumber}`,
						...V3_NOTARY_STATIC_LINES,
					],
					details: CERTIFICATE_DETAIL_LABELS.map((label, index) => ({
						label,
						value: prefill.notary?.details[index] ?? "",
					})),
				}
			: null,
	}
}

function pending(
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	rect: Rect,
	text: PendingFieldText
) {
	drawPendingField(page, fonts, rect, text)
}

/** A slim one-line slot: the caption only. See `PendingFieldVariant`. */
function slot(page: PDFPage, fonts: CertificateTemplateFonts, rect: Rect, text: PendingFieldText) {
	drawPendingField(page, fonts, rect, text, "compact")
}

function box(page: PDFPage, rect: Rect, borderWidth = 0.6) {
	page.drawRectangle({ ...rect, borderColor: RULE, borderWidth })
}

function drawSwornBlock(page: PDFPage, fonts: CertificateTemplateFonts, layout: CertificateLayout) {
	const { left, contentWidth, swornTop } = layout.bounds
	const height = swornTop - (layout.rects.swornDate.y - 30)
	box(page, { x: left, y: swornTop - height, width: contentWidth, height })

	const title = "JURAT"
	const titleWidth = fonts.timesBold.widthOfTextAtSize(title, 13)
	page.drawText(title, {
		x: left + (contentWidth - titleWidth) / 2,
		y: swornTop - 20,
		size: 13,
		font: fonts.timesBold,
		color: INK,
	})

	page.drawText(fonts.clean(SWORN_LEAD), {
		x: left + 8,
		y: swornTop - 40,
		size: 10,
		font: fonts.times,
		color: INK,
	})

	// The date sits on its own centred line rather than inline in the
	// sentence: inline, its rect would depend on where the surrounding words
	// wrapped, and the overlay has to know where to paint without measuring.
	pending(page, fonts, layout.rects.swornDate, CERTIFICATE_PENDING_TEXT.swornDate)

	let y = layout.rects.swornDate.y - 12
	for (const line of wrap(SWORN_TAIL, fonts.times, 10, contentWidth - 16)) {
		page.drawText(fonts.clean(line), {
			x: left + 8,
			y,
			size: 10,
			font: fonts.times,
			color: INK,
		})
		y -= 12
	}
}

function drawSignerTable(
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	layout: CertificateLayout
) {
	const { left, tableTop } = layout.bounds
	const columns = layout.rects.signerRows[0]
		? [
				layout.rects.signerRows[0].identity.x - 2.5 - left,
				layout.rects.signerRows[0].issuance.x - layout.rects.signerRows[0].identity.x,
				layout.bounds.right - layout.rects.signerRows[0].issuance.x + 2.5,
			]
		: []

	let x = left
	SIGNER_HEADERS.forEach((header, index) => {
		const width = columns[index] ?? 0
		page.drawRectangle({
			x,
			y: tableTop - 18,
			width,
			height: 18,
			color: HEADER_FILL,
			borderColor: RULE,
			borderWidth: 0.4,
		})
		page.drawText(fonts.clean(header), {
			x: x + 4,
			y: tableTop - 13,
			size: 6.5,
			font: fonts.helveticaBold,
			color: INK,
		})
		x += width
	})

	// Every reserved row is drawn, filled or not. A table that only showed
	// the rows it had would change height when a signer was added, moving
	// every rect beneath it out from under its own white-out.
	layout.rects.signerRows.forEach(row => {
		const rowTop = row.identity.y + row.identity.height + 2.5
		const rowHeight = row.identity.height + 5
		let cellX = left
		columns.forEach((width: number) => {
			page.drawRectangle({
				x: cellX,
				y: rowTop - rowHeight,
				width,
				height: rowHeight,
				borderColor: RULE,
				borderWidth: 0.4,
			})
			cellX += width
		})
		pending(page, fonts, row.name, CERTIFICATE_PENDING_TEXT.signerName)
		pending(page, fonts, row.identity, CERTIFICATE_PENDING_TEXT.signerIdentity)
		pending(page, fonts, row.issuance, CERTIFICATE_PENDING_TEXT.signerIssuance)
	})
}

function drawNotaryBlock(
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	layout: CertificateLayout
) {
	const { left, contentWidth, notaryTop } = layout.bounds
	const bottom = layout.rects.notarySeal.y - (layout.rects.notarySeal.height ? 31 : 0)
	box(page, { x: left, y: bottom, width: contentWidth, height: notaryTop - bottom })

	pending(page, fonts, layout.rects.notarySeal, CERTIFICATE_PENDING_TEXT.notarySeal)
	pending(page, fonts, layout.rects.notaryIdentity, CERTIFICATE_PENDING_TEXT.notaryIdentity)
	pending(page, fonts, layout.rects.notaryQr, CERTIFICATE_PENDING_TEXT.notaryQr)
	pending(page, fonts, layout.rects.signature, CERTIFICATE_PENDING_TEXT.signature)
	pending(page, fonts, layout.rects.signedStamp, CERTIFICATE_PENDING_TEXT.signedStamp)
	pending(page, fonts, layout.rects.ipLocation, CERTIFICATE_PENDING_TEXT.ipLocation)
}

function drawDetails(page: PDFPage, fonts: CertificateTemplateFonts, layout: CertificateLayout) {
	const { left } = layout.bounds
	const headerY = layout.rects.notaryDetails.y + layout.rects.notaryDetails.height + 4

	page.drawText("NOTARY DETAILS", {
		x: left,
		y: headerY,
		size: 7,
		font: fonts.helveticaBold,
		color: INK,
	})

	// Labels are static chrome; only the values are pending, so the overlay
	// paints one box rather than nine.
	CERTIFICATE_DETAIL_LABELS.forEach((label, index) => {
		page.drawText(fonts.clean(`${label}:`), {
			x: left,
			y: layout.rects.notaryDetails.y + layout.rects.notaryDetails.height - 8 - index * 12,
			size: 7,
			font: fonts.helvetica,
			color: INK,
		})
	})

	pending(page, fonts, layout.rects.notaryDetails, CERTIFICATE_PENDING_TEXT.notaryDetails)
}

function drawEnbColumn(page: PDFPage, fonts: CertificateTemplateFonts, layout: CertificateLayout) {
	const enb = layout.rects.enb
	const columnX = enb.x - 8
	const columnWidth = enb.width + 16
	const top = enb.y + enb.height + 32

	box(page, { x: columnX, y: top - 52, width: columnWidth, height: 52 })
	page.drawText("ENB Document Entry No.", {
		x: columnX + 8,
		y: top - 14,
		size: 8,
		font: fonts.helveticaBold,
		color: INK,
	})
	page.drawText(fonts.clean("Doc No. · Page No. · Month No. · Series Year"), {
		x: columnX + 8,
		y: top - 26,
		size: 6.5,
		font: fonts.helvetica,
		color: INK,
	})
	pending(page, fonts, enb, CERTIFICATE_PENDING_TEXT.enb)

	pending(page, fonts, layout.rects.edst, CERTIFICATE_PENDING_TEXT.edst)

	page.drawText("ENP Document Verification", {
		x: layout.rects.verifyQr.x,
		y: layout.rects.verifyQr.y + layout.rects.verifyQr.height + 6,
		size: 7,
		font: fonts.helvetica,
		color: INK,
	})
	pending(page, fonts, layout.rects.verifyQr, CERTIFICATE_PENDING_TEXT.verifyQr)
}

async function drawScLink(
	pdf: PDFDocument,
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	layout: CertificateLayout,
	style: CertificateStyle = certificateStyle(layout.version)
) {
	// v10 is frozen at its 4759584 chrome, so it keeps this style-based grey
	// box like v5–v9. The owner-reference blue microsite box belongs to v11
	// alone (`composeCertificateV11` calls `drawReferenceScPortals`).
	// The reference's box is 202x22 at the page's very bottom edge, in a 50%
	// grey 1pt rule — not the 268x32 dark box at the content band's floor that
	// v1-v4 draw. Version-split on the style, like everything else here.
	const reference = style.scLabel.align === "center"
	const width = reference ? 202 : 268
	const height = reference ? 22 : 32
	const x = layout.bounds.right - width
	const y = reference ? 28 : layout.bounds.bottom
	box(page, { x, y, width, height }, reference ? style.containerWidth : 0.6)
	drawStyledChrome(page, fonts, style.scLabel, SC_PORTALS_LABEL, {
		x: x + 6,
		y: y + height - 10,
		width: width - 12,
	})
	drawStyledChrome(page, fonts, style.scUrl, SC_PORTALS_URL, {
		x: x + 6,
		y: y + height - 18,
		width: width - 12,
	})
	void pdf
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
	const lines: string[] = []
	let current = ""
	for (const word of text.split(/\s+/).filter(Boolean)) {
		const next = current ? `${current} ${word}` : word
		if (font.widthOfTextAtSize(next, size) <= maxWidth) current = next
		else {
			if (current) lines.push(current)
			current = word
		}
	}
	if (current) lines.push(current)
	return lines
}

// ================================================================== v2 =====
//
// The compact certificate. Everything below reads its grid from
// {@link CERTIFICATE_V2} — the same constants the rects were derived from — so
// a label and its value slot cannot end up on different baselines.

/** The sworn sentence, as the runs it is typeset from. */
const V2_SWORN_LEAD_BOLD = "SUBSCRIBED AND SWORN"
const V2_SWORN_LEAD = " to before me through electronic means this "
const V2_SWORN_TAIL =
	", in accordance with the Rules on Electronic Notarization, with the affiant showing the " +
	"following competent evidence of identity."

/**
 * The sworn clause, with the date slot INLINE in the sentence.
 *
 * v1 put the date on its own centred line, for a good reason: inline, a rect's
 * position depends on where the surrounding words happen to wrap, and
 * `certificateLayout` cannot measure text. v2 inverts that — the SLOT is
 * fixed, at {@link CERTIFICATE_V2.swornDateOffset}, and the sentence is
 * typeset around it. The lead runs up to the slot, the tail resumes after it
 * and wraps into the lines below.
 *
 * The one thing that could go wrong is the lead outgrowing the space before
 * the slot, which would print the sentence over the date. That is a pure
 * function of the two standard fonts, so `certificate-layout.spec.ts` measures
 * it and fails there instead.
 */
function drawSwornBlockV2(
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	layout: CertificateLayout
) {
	const { left, contentWidth, swornTop } = layout.bounds
	const { pad, swornHeight, swornTitleDrop, swornLeading, swornSize } = CERTIFICATE_V2
	const date = layout.rects.swornDate

	box(page, { x: left, y: swornTop - swornHeight, width: contentWidth, height: swornHeight }, 0.7)

	const title = "JURAT"
	const titleWidth = fonts.timesBold.widthOfTextAtSize(title, 13)
	page.drawText(title, {
		x: left + (contentWidth - titleWidth) / 2,
		y: swornTop - swornTitleDrop,
		size: 13,
		font: fonts.timesBold,
		color: INK,
	})

	// Line 1: the lead, then the slot at its fixed x.
	const firstBaseline = date.y + 3
	const boldWidth = fonts.timesBold.widthOfTextAtSize(V2_SWORN_LEAD_BOLD, swornSize)
	page.drawText(fonts.clean(V2_SWORN_LEAD_BOLD), {
		x: left + pad,
		y: firstBaseline,
		size: swornSize,
		font: fonts.timesBold,
		color: INK,
	})
	page.drawText(fonts.clean(V2_SWORN_LEAD), {
		x: left + pad + boldWidth,
		y: firstBaseline,
		size: swornSize,
		font: fonts.times,
		color: INK,
	})
	slot(page, fonts, date, CERTIFICATE_PENDING_TEXT.swornDate)

	// The tail resumes immediately after the slot on the same line, then wraps
	// to the full content width — which is what makes it read as one sentence
	// with a blank in it rather than as a caption under a box.
	//
	// JUSTIFIED, like the reference: every line but the last is stretched to
	// its right edge by widening the spaces. A ragged right edge is what makes
	// a legal recital look like a form letter, and the stretch is applied with
	// the `Tw` text-state operator rather than by placing words individually,
	// so the line stays ONE show-operator and a text extractor still recovers
	// it as a sentence.
	const tailStart = date.x + date.width + 3
	const lines = wrapJustified(fonts.clean(V2_SWORN_TAIL), fonts.times, swornSize, [
		left + contentWidth - pad - tailStart,
		...Array.from({ length: 6 }, () => contentWidth - pad * 2),
	])

	lines.forEach((line, index) => {
		const x = index === 0 ? tailStart : left + pad
		const room = index === 0 ? left + contentWidth - pad - tailStart : contentWidth - pad * 2
		const baseline = firstBaseline - index * swornLeading
		const last = index === lines.length - 1
		drawJustifiedLine(page, line, {
			x,
			y: baseline,
			room,
			size: swornSize,
			font: fonts.times,
			justify: !last,
		})
	})
}

/**
 * Greedy wrap where each line may have its own width.
 *
 * The first line of the sworn tail starts after the inline date slot and is
 * therefore shorter than the rest; a wrapper with one width would either
 * overflow that line or waste the others.
 */
function wrapJustified(text: string, font: PDFFont, size: number, widths: number[]): string[] {
	const words = text.split(/\s+/).filter(Boolean)
	const lines: string[] = []
	let current = ""
	const roomFor = (index: number) => widths[Math.min(index, widths.length - 1)] ?? 0

	for (const word of words) {
		const next = current ? `${current} ${word}` : word
		if (current && font.widthOfTextAtSize(next, size) > roomFor(lines.length)) {
			lines.push(current)
			current = word
			continue
		}
		current = next
	}
	if (current) lines.push(current)
	return lines
}

/**
 * One line, stretched to `room` when asked.
 *
 * `Tw` adds its argument to every space character's advance, so the extra
 * width is divided by the number of spaces and the operator does the rest.
 * Restored to 0 afterwards, like `setCharacterSpacing` is, so a later draw on
 * the same page is unaffected.
 */
function drawJustifiedLine(
	page: PDFPage,
	line: string,
	options: {
		x: number
		y: number
		room: number
		size: number
		font: PDFFont
		justify: boolean
	}
) {
	const { x, y, room, size, font, justify } = options
	const spaces = (line.match(/ /g) ?? []).length
	const natural = font.widthOfTextAtSize(line, size)
	const extra = justify && spaces > 0 ? (room - natural) / spaces : 0

	if (extra > 0) page.pushOperators(setWordSpacing(extra))
	page.drawText(line, { x, y, size, font, color: INK })
	if (extra > 0) page.pushOperators(setWordSpacing(0))
}

function drawSignerTableV2(
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	layout: CertificateLayout
) {
	const { left, tableTop } = layout.bounds
	const { tableHeaderHeight, signerRowHeight, cellInset } = CERTIFICATE_V2
	const columns = CERTIFICATE_SIGNER_COLUMNS_V2

	let x = left
	SIGNER_HEADERS.forEach((header, index) => {
		const width = columns[index] ?? 0
		page.drawRectangle({
			x,
			y: tableTop - tableHeaderHeight,
			width,
			height: tableHeaderHeight,
			color: HEADER_FILL,
			borderColor: RULE,
			borderWidth: 0.4,
		})
		page.drawText(fonts.clean(header), {
			x: x + 4,
			y: tableTop - 12,
			size: 6.5,
			font: fonts.helveticaBold,
			color: INK,
		})
		x += width
	})

	// Every reserved row is drawn, filled or not. A table that only showed the
	// rows it had would change height the moment a signer was added, moving
	// every rect beneath it out from under its own white-out.
	layout.rects.signerRows.forEach(row => {
		const rowTop = row.name.y + row.name.height + cellInset
		let cellX = left
		columns.forEach((width: number) => {
			page.drawRectangle({
				x: cellX,
				y: rowTop - signerRowHeight,
				width,
				height: signerRowHeight,
				borderColor: RULE,
				borderWidth: 0.4,
			})
			cellX += width
		})
		// The column headers already say WHAT each cell holds, so the slots say
		// only who fills them and when — which is the half a reader cannot infer.
		slot(page, fonts, row.name, CERTIFICATE_PENDING_TEXT.signerName)
		slot(page, fonts, row.identity, CERTIFICATE_PENDING_TEXT.signerIdentity)
		slot(page, fonts, row.issuance, CERTIFICATE_PENDING_TEXT.signerIssuance)
	})
}

/** The three static lines of the notary's name block, under the name itself. */
const V2_NOTARY_STATIC_LINES = ["Electronic Notary Public", "Republic of the Philippines"]

/**
 * The notary card: a bordered block in two halves.
 *
 * Left — the commission marks and who holds them: seal, name block, QR. The
 * name and the roll number are slim slots inside otherwise printed lines,
 * because "Electronic Notary Public" and "Republic of the Philippines" are
 * true of whoever ends up notarizing it and can be set at upload.
 *
 * Right — the act: the ink slot, then the two status lines. Those two are
 * drawn here with their printed labels and a slot after each, and the overlay
 * erases and redraws the WHOLE line — so the label is painted twice over the
 * document's life and the invariant stays "one white-out per layout rect".
 */
function drawNotaryCardV2(
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	layout: CertificateLayout
) {
	const { left, right, contentWidth, notaryTop } = layout.bounds
	const { notaryCardHeight, pad } = CERTIFICATE_V2
	const bottom = notaryTop - notaryCardHeight
	const middle = left + contentWidth / 2

	box(page, { x: left, y: bottom, width: contentWidth, height: notaryCardHeight }, 0.7)
	page.drawLine({
		start: { x: middle, y: bottom },
		end: { x: middle, y: notaryTop },
		thickness: 0.7,
		color: RULE,
	})

	pending(page, fonts, layout.rects.notarySeal, CERTIFICATE_PENDING_TEXT.notarySeal)
	pending(page, fonts, layout.rects.notaryQr, CERTIFICATE_PENDING_TEXT.notaryQr)

	// --- the name block ---------------------------------------------------
	const identity = layout.rects.notaryIdentity
	const nameSlot: Rect = {
		x: identity.x,
		y: identity.y + identity.height - 10,
		width: identity.width,
		height: 10,
	}
	slot(page, fonts, nameSlot, CERTIFICATE_PENDING_TEXT.notaryIdentity)

	const rollLabel = "Roll of Attorneys No."
	const rollLabelWidth = fonts.helvetica.widthOfTextAtSize(rollLabel, 6.5)
	const rollBaseline = identity.y + identity.height - 20
	page.drawText(rollLabel, {
		x: identity.x,
		y: rollBaseline,
		size: 6.5,
		font: fonts.helvetica,
		color: INK,
	})
	slot(
		page,
		fonts,
		{
			x: identity.x + rollLabelWidth + 3,
			y: rollBaseline - 2,
			width: Math.max(0, identity.width - rollLabelWidth - 3),
			height: 9,
		},
		CERTIFICATE_PENDING_TEXT.notaryRoll
	)

	V2_NOTARY_STATIC_LINES.forEach((line, index) => {
		const text = fonts.clean(line)
		const width = fonts.helvetica.widthOfTextAtSize(text, 6.5)
		page.drawText(text, {
			x: identity.x + Math.max(0, (identity.width - width) / 2),
			y: rollBaseline - 10 - index * 9,
			size: 6.5,
			font: fonts.helvetica,
			color: INK,
		})
	})

	// --- the act ----------------------------------------------------------
	pending(page, fonts, layout.rects.signature, CERTIFICATE_PENDING_TEXT.signature)

	const meta: Array<[Rect, string, PendingFieldText]> = [
		[layout.rects.signedStamp, "Digitally signed on", CERTIFICATE_PENDING_TEXT.signedStamp],
		[layout.rects.ipLocation, "IP Geolocation:", CERTIFICATE_PENDING_TEXT.ipLocation],
	]
	for (const [rect, label, text] of meta) {
		const labelWidth = fonts.helvetica.widthOfTextAtSize(label, 6.5)
		page.drawText(label, {
			x: rect.x,
			y: rect.y + 2.5,
			size: 6.5,
			font: fonts.helvetica,
			color: INK,
		})
		slot(
			page,
			fonts,
			{
				x: rect.x + labelWidth + 3,
				y: rect.y,
				width: Math.max(0, rect.x + rect.width - (rect.x + labelWidth + 3)),
				height: rect.height,
			},
			text
		)
	}
	void right
	void pad
}

/**
 * The commission table: nine printed labels, each with its own value slot.
 *
 * v1 drew one pending box over the whole value column, which is why its
 * certificate read as a single giant placeholder where the finished page has
 * nine neat rows. Here each label keeps its baseline and gets a slim slot on
 * it, so the unfilled page has the SHAPE of the filled one.
 */
function drawDetailsV2(page: PDFPage, fonts: CertificateTemplateFonts, layout: CertificateLayout) {
	const { left, detailsTop } = layout.bounds
	const { detailsHeaderHeight, detailsWidthFraction, detailsRowHeight } = CERTIFICATE_V2
	const width = layout.bounds.contentWidth * detailsWidthFraction
	const rowsTop = detailsTop - detailsHeaderHeight
	const bottom =
		layout.rects.notaryDetailRows[layout.rects.notaryDetailRows.length - 1]?.y ??
		rowsTop - CERTIFICATE_DETAIL_LABELS.length * detailsRowHeight

	box(page, { x: left, y: bottom - 3, width, height: detailsTop - bottom + 3 }, 0.7)
	page.drawRectangle({
		x: left,
		y: rowsTop,
		width,
		height: detailsHeaderHeight,
		color: HEADER_FILL,
		borderColor: RULE,
		borderWidth: 0.4,
	})
	page.drawText("NOTARY DETAILS", {
		x: left + 6,
		y: detailsTop - 12,
		size: 6.5,
		font: fonts.helveticaBold,
		color: INK,
	})

	const labelRoom = Math.max(0, rectLabelRoom(layout) - 8)
	CERTIFICATE_DETAIL_LABELS.forEach((label, index) => {
		const rect = layout.rects.notaryDetailRows[index]
		if (!rect) return
		const text = fitChrome(fonts.clean(`${label}:`), fonts.helvetica, 6.5, labelRoom)
		page.drawText(text, {
			x: left + 6,
			y: rect.y + 2.5,
			size: 6.5,
			font: fonts.helvetica,
			color: INK,
		})
		slot(page, fonts, rect, CERTIFICATE_PENDING_TEXT.notaryDetails)
	})
}

function drawEnbColumnV2(
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	layout: CertificateLayout
) {
	const { detailsTop } = layout.bounds
	const { enbBoxHeight, pad } = CERTIFICATE_V2
	const enb = layout.rects.enb
	const columnX = enb.x - pad
	const columnWidth = enb.width + pad * 2

	box(page, { x: columnX, y: detailsTop - enbBoxHeight, width: columnWidth, height: enbBoxHeight })
	page.drawText("ENB Document Entry No.", {
		x: columnX + pad,
		y: detailsTop - 13,
		size: 8,
		font: fonts.helveticaBold,
		color: INK,
	})
	page.drawText(fonts.clean("Doc No. · Page No. · Month No. · Series Year"), {
		x: columnX + pad,
		y: detailsTop - 24,
		size: 6.5,
		font: fonts.helvetica,
		color: INK,
	})
	slot(page, fonts, enb, CERTIFICATE_PENDING_TEXT.enb)

	slot(page, fonts, layout.rects.edst, CERTIFICATE_PENDING_TEXT.edst)

	page.drawText("ENP Document Verification", {
		x: layout.rects.verifyQr.x,
		y: layout.rects.verifyQr.y + layout.rects.verifyQr.height + 5,
		size: 6.5,
		font: fonts.helvetica,
		color: INK,
	})
	pending(page, fonts, layout.rects.verifyQr, CERTIFICATE_PENDING_TEXT.verifyQr)
}

// ================================================================== v3 =====
//
// Same geometry as v2 (`certificateLayout(3)` IS `layoutV2(3)`), different
// composition. v2 draws promises; v3 draws the page.
//
// What changes, and why each one:
//
//  - the notary block, the nine commission values and the commission seal are
//    PRINTED from the initiator's profile. They are knowable at registration
//    for a document its uploader initiates, and the reason v1/v2 refused to
//    print them — the snapshot is frozen at the ACT — is answered by the
//    overlay redrawing them from that snapshot rather than by leaving the page
//    blank (see `drawNotaryBlockValues`);
//  - both QR symbols encode the verification LANDING PAGE. Scannable from the
//    moment of upload, and replaced with the coded deep link at the act;
//  - everything the act genuinely decides is a clean blank or a thin blank
//    rule: the sworn date inside the sentence, the two status lines, eDST, the
//    ENB entry, the notary's ink, the affiants' identity cells;
//  - NO pending chrome anywhere. A legal form leaves a blank; it does not
//    leave a dashed blue box explaining that a blank is coming. v1 and v2
//    documents keep theirs, which is why this is a third branch rather than an
//    edit to the second.
//
// ## The ENB entry stays blank, deliberately
//
// It is the one value that could technically be allocated early, and it must
// not be. `enb_sequences` is a per-(organization, notary, year) register and a
// number taken at upload for a document that is never notarized is a gap in a
// legal book nobody can explain. The number is assigned by the act, so the box
// composed at registration is empty — communicated, not an oversight.

/** Blank everything: the unclaimed jurat, and the honest default. */
const BLANK_PREFILL: CertificatePrefill = {
	notary: null,
	seal: null,
	verifyBaseUrl: "",
	signers: [],
	edstLabel: "",
	edstReference: null,
	edstDetails: [],
	enbEntry: "",
	swornDate: "",
	signedStamp: "",
	ipLocation: "",
}

/**
 * A blank line, the way a printed form leaves one.
 *
 * Grey rather than black so it reads as "space for a value" instead of as a
 * drawn rule, and inset upward from the slot's floor so the stroke lands
 * strictly INSIDE the rect — the overlay whites out exactly the layout's rect,
 * and half a stroke outside it would survive the act as a hairline under the
 * real value.
 */
const BLANK_RULE = rgb(0.55, 0.57, 0.6)

function blankRule(page: PDFPage, rect: Rect, inset = 0) {
	const y = rect.y + 1
	const x = rect.x + inset
	const width = rect.width - inset
	if (width <= 0) return
	page.drawLine({
		start: { x, y },
		end: { x: x + width, y },
		thickness: 0.5,
		color: BLANK_RULE,
	})
}

/** A QR at a layout rect, or nothing when this deployment has no web URL. */
function qrAt(page: PDFPage, rect: Rect, url: string) {
	if (!url) return
	drawQrCode(page, url, { x: rect.x, y: rect.y, size: rect.width })
}

/**
 * The prefilled certificate page.
 *
 * Drawn in two halves on purpose. The chrome and the blanks are drawn here,
 * because they are v3's own design; the notary block is drawn by
 * `drawNotaryBlockValues`, which is the SAME function the act's overlay uses,
 * because those values have to land in the same place at both moments or the
 * page visibly shifts when the document is notarized.
 */
/**
 * The grid a prefilled version is drawn on.
 *
 * v4 differs from v3 in exactly two numbers — a 96pt notary card holding a
 * 200x60 ink box — and is otherwise a spread of v2's budget. Resolved once
 * here and threaded down rather than read from `CERTIFICATE_V2` inside each
 * draw function: those reads would still be CORRECT for v4 (the spread makes
 * them equal) but only by accident, and a later v5 override would make them
 * quietly wrong in whichever function nobody remembered to change.
 */
type PrefilledBudget =
	| typeof CERTIFICATE_V2
	| typeof CERTIFICATE_V4
	| typeof CERTIFICATE_V5
	| typeof CERTIFICATE_V6
	| typeof CERTIFICATE_V7
	| typeof CERTIFICATE_V8

/**
 * The grid a prefilled page's chrome is drawn on.
 *
 * The white-outs at the act use the layout rects. The borders drawn here have
 * to use the same row height, or a cell erase slices the rules and leaves the
 * ticks that only show up on the sealed page. v10's rects are v9's (v6 for a
 * jurat, v8 otherwise); drawing them with v2's 20pt rows was that mismatch.
 */
export function certificateChromeBudget(
	version: number,
	clause?: CertificateClauseKey
): PrefilledBudget {
	// v9 and v10 reuse v6's chrome for a jurat and v8's for every other act.
	// The rects come from those same layouts, so the chrome has to as well.
	if (version === 9 || version === 10) {
		return clause && clause !== "JURAT" ? CERTIFICATE_V8 : CERTIFICATE_V6
	}
	if (version === 8) return CERTIFICATE_V8
	if (version === 7) return CERTIFICATE_V7
	if (version === 6) return CERTIFICATE_V6
	if (version === 5) return CERTIFICATE_V5
	return version === 4 ? CERTIFICATE_V4 : CERTIFICATE_V2
}

function prefilledBudget(version: number, clause?: CertificateClauseKey): PrefilledBudget {
	return certificateChromeBudget(version, clause)
}

/** The face a styled block is set in. */
function faceFor(fonts: CertificateTemplateFonts, style: BlockStyle): PDFFont {
	if (style.serif) return style.bold ? fonts.timesBold : fonts.times
	return style.bold ? fonts.helveticaBold : fonts.helvetica
}

/** Width of the label column before the first detail value slot. */
function rectLabelRoom(layout: CertificateLayout): number {
	const first = layout.rects.notaryDetailRows[0]
	if (!first) return 0
	return Math.max(0, first.x - layout.bounds.left)
}

/** Ellipsis-fit chrome text so a long label cannot cross into the value column. */
function fitChrome(text: string, font: PDFFont, size: number, maxWidth: number): string {
	if (maxWidth <= 0) return ""
	if (font.widthOfTextAtSize(text, size) <= maxWidth) return text
	let end = text.length
	while (end > 0) {
		const candidate = `${text.slice(0, end)}...`
		if (font.widthOfTextAtSize(candidate, size) <= maxWidth) return candidate
		end -= 1
	}
	return "..."
}

/**
 * One styled line, left-aligned at `x` or centred across `width`.
 *
 * The chrome's counterpart to `drawStyled` in the overlay. Both read the same
 * {@link CertificateStyle}, which is what makes the composed page and the
 * sealed page agree about a block's typeface and size rather than merely
 * happening to.
 */
function drawStyledChrome(
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	style: BlockStyle,
	text: string,
	box: { x: number; y: number; width: number }
) {
	const font = faceFor(fonts, style)
	const clean = fonts.clean(text)
	if (!clean) return
	const fitted = fitChrome(clean, font, style.size, Math.max(0, box.width))
	if (!fitted) return
	const textWidth = font.widthOfTextAtSize(fitted, style.size)
	const x = style.align === "center" ? box.x + Math.max(0, (box.width - textWidth) / 2) : box.x
	page.drawText(fitted, { x, y: box.y, size: style.size, font, color: INK })
}

async function drawCertificateV3(
	pdf: PDFDocument,
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	layout: CertificateLayout,
	prefill: CertificatePrefill,
	courtSeal: PDFImage | null = null
) {
	const budget = prefilledBudget(layout.version, layout.clause)
	const style = certificateStyle(layout.version)

	// The reference frames whole GROUPS of blocks — the sworn clause, and the
	// signer table together with the notary card — rather than boxing each one
	// separately. Drawn first so every block's own chrome sits on top of it.
	for (const container of layout.bounds.containers ?? []) {
		box(page, container, style.containerWidth)
	}
	// Exactly as many identity rows as there are affiants, once they are known.
	// The blank path knows neither the notary nor the signers, so it falls back
	// to the full reserved capacity — six ruled empty rows, which is what it has
	// always drawn.
	const rowCount = prefill.notary
		? Math.min(prefill.signers.length, layout.signerCapacity)
		: layout.signerCapacity

	drawSwornBlockV3(page, fonts, layout, prefill, budget, style)
	drawSignerTableV3(page, fonts, layout, rowCount, budget, style)
	drawNotaryCardV3(page, fonts, layout, prefill, budget, style)
	drawDetailsV3(page, fonts, layout, budget, style, prefill.notary?.details ?? null)
	drawEnbColumnV3(page, fonts, layout, prefill, budget, style)
	await drawScLink(pdf, page, fonts, layout, style)

	// All four faces, so the overlay's style table can pick Times. Passing
	// only the two Helvetica faces is how the notary block came to be set in
	// the wrong typeface at both moments at once.
	const values = {
		regular: fonts.helvetica,
		bold: fonts.helveticaBold,
		serifRegular: fonts.times,
		serifBold: fonts.timesBold,
	}

	// Every value the ACT will redraw, drawn here from what registration knows,
	// through the same function the overlay uses. Empty strings draw nothing, so
	// the blank path's missing register entry is simply an empty box.
	drawCertificateActValues(
		page,
		layout,
		{
			enbEntry: prefill.enbEntry,
			edstLabel: prefill.edstLabel,
			edstReference: prefill.edstReference,
			edstDetails: prefill.edstDetails,
			swornDate: prefill.swornDate,
			...(prefill.clauseFacts ? { clauseFacts: prefill.clauseFacts } : {}),
			signedStamp: prefill.signedStamp,
			ipLocation: prefill.ipLocation,
			...(prefill.clauseOverride ? { clauseOverride: prefill.clauseOverride } : {}),
			// Names only, unless the host already supplied competent evidence.
			// The sealed copy otherwise fills the identity cells at the act.
			signerRows: Array.from({ length: layout.signerCapacity }, (_unused, index) => {
				const detailed = prefill.signerDetails?.[index]
				if (detailed) return detailed
				const name = prefill.notary ? prefill.signers[index] : undefined
				return name ? { name, identity: "", issuance: "" } : null
			}),
		},
		values
	)

	// Last, over the chrome, and only when there is a notary. An unclaimed
	// jurat leaves these three regions as they were drawn: an empty seal
	// square, an empty name block, nine empty value slots beside their printed
	// labels. The act fills them from the snapshot.
	if (!prefill.notary) return
	drawNotaryBlockValues(
		page,
		layout,
		{
			notaryName: prefill.notary.name,
			notaryRollLines: [
				`Roll of Attorneys No. ${prefill.notary.rollNumber}`,
				...V3_NOTARY_STATIC_LINES,
			],
			notaryDetails: CERTIFICATE_DETAIL_LABELS.map((label, index) => ({
				label,
				value: prefill.notary?.details[index] ?? "",
			})),
			sealVerification: prefill.verifyBaseUrl,
		},
		values,
		prefill.seal,
		{ paintLabels: true, courtSeal }
	)
}

/**
 * The static lines under the notary's name, printed whoever they are.
 *
 * Spelled the same as `resolvedCertificateValues`' tail, because the overlay
 * redraws all three at the act and a different wording would make the sealed
 * page differ from the composed one in a way no test would notice.
 */
const V3_NOTARY_STATIC_LINES = ["Electronic Notary Public", "Republic of the Philippines"]

/** v2's sworn clause with a blank rule where its date slot was. */
function drawSwornBlockV3(
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	layout: CertificateLayout,
	prefill: CertificatePrefill,
	budget: PrefilledBudget,
	style: CertificateStyle
) {
	const { left, contentWidth, swornTop } = layout.bounds
	const { pad, swornHeight, swornTitleDrop, swornLeading } = budget
	const swornSize = style.swornBody.size
	const date = layout.rects.swornDate

	// v7 and v8: the act's own title as chrome. The body — wording and blanks —
	// is an act value, drawn by `drawCertificateActValues` into the clause
	// rect(s): the whole clause on v7, the opening and closing on v8.
	if (layout.clause) {
		if (prefill.clauseOverride) return
		drawStyledChrome(
			page,
			fonts,
			style.juratTitle,
			// v8 (a closing rect exists) prints the sectioned certificate's title —
			// e.g. "AFFIRMATION OR OATH"; v7 keeps the title its signers were shown.
			(layout.rects.clauseClosing ? certificateClauseSections : certificateClause)(layout.clause, {
				date: "",
				totalPages: 2,
				parcels: 1,
			}).title,
			{ x: left, y: swornTop - swornTitleDrop, width: contentWidth }
		)
		return
	}

	// v3/v4 box the clause; v5's container already frames it, and a second box
	// inside one would double the rule.
	if (!layout.bounds.containers) {
		box(
			page,
			{ x: left, y: swornTop - swornHeight, width: contentWidth, height: swornHeight },
			style.ruleWidth
		)
	}

	drawStyledChrome(page, fonts, style.juratTitle, "JURAT", {
		x: left,
		y: swornTop - swornTitleDrop,
		width: contentWidth,
	})

	const firstBaseline = date.y + 3
	const leadFont = faceFor(fonts, style.swornLead)
	const boldWidth = leadFont.widthOfTextAtSize(V2_SWORN_LEAD_BOLD, style.swornLead.size)
	page.drawText(fonts.clean(V2_SWORN_LEAD_BOLD), {
		x: left + pad,
		y: firstBaseline,
		size: style.swornLead.size,
		font: leadFont,
		color: INK,
	})
	page.drawText(fonts.clean(V2_SWORN_LEAD), {
		x: left + pad + boldWidth,
		y: firstBaseline,
		size: swornSize,
		font: faceFor(fonts, style.swornBody),
		color: INK,
	})

	// The COMPOSITION date, printed by `drawCertificateActValues` alongside the
	// rest of the act's values — the act redraws it with the date somebody
	// actually swore on. A blank rule only when there is no date to print at
	// all, so the clause still reads as a recital with a blank in it rather
	// than as a sentence with a hole.
	if (!prefill.swornDate) blankRule(page, date)

	// The comma belongs on the date, which is centred in the slot and redrawn
	// at the act. Leaving it on the tail pins it to the slot's right edge, so
	// a shorter date reads "2026      ,". A blank slot keeps the comma here,
	// where the missing date will be.
	const tail = prefill.swornDate ? V2_SWORN_TAIL.replace(/^,\s*/, "") : V2_SWORN_TAIL
	const tailStart = date.x + date.width + 3
	const lines = wrapJustified(fonts.clean(tail), faceFor(fonts, style.swornBody), swornSize, [
		left + contentWidth - pad - tailStart,
		...Array.from({ length: 6 }, () => contentWidth - pad * 2),
	])

	lines.forEach((line, index) => {
		const x = index === 0 ? tailStart : left + pad
		const room = index === 0 ? left + contentWidth - pad - tailStart : contentWidth - pad * 2
		drawJustifiedLine(page, line, {
			x,
			y: firstBaseline - index * swornLeading,
			room,
			size: swornSize,
			font: faceFor(fonts, style.swornBody),
			justify: index !== lines.length - 1,
		})
	})
}

/**
 * The identity table: headers and every reserved row, all cells blank.
 *
 * No blank rule in the cells. The table's own rules already delimit each one,
 * and a rule inside a ruled cell reads as a mistake rather than as a blank —
 * which is exactly how the reference certificate prints it.
 */
function drawSignerTableV3(
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	layout: CertificateLayout,
	rowCount: number,
	budget: PrefilledBudget,
	style: CertificateStyle
) {
	const { left, tableTop } = layout.bounds
	const { tableHeaderHeight, signerRowHeight, cellInset } = budget
	const columns = CERTIFICATE_SIGNER_COLUMNS_V2

	let x = left
	SIGNER_HEADERS.forEach((header, index) => {
		const width = columns[index] ?? 0
		page.drawRectangle({
			x,
			y: tableTop - tableHeaderHeight,
			width,
			height: tableHeaderHeight,
			color: HEADER_FILL,
			borderColor: RULE,
			borderWidth: style.ruleWidth,
		})
		// Centred in its own cell on v5, left-aligned before it.
		drawStyledChrome(page, fonts, style.tableHeader, header, {
			x: x + 4,
			y: tableTop - tableHeaderHeight / 2 - style.tableHeader.size / 2 + 1,
			width: width - 8,
		})
		x += width
	})

	// As many rows as there are affiants — see the note in `drawCertificateV3`.
	//
	// v1 and v2 had to draw all six because a signer could be ADDED after
	// registration, and a table that grew would move every rect beneath it out
	// from under its own white-out. v3 cannot: the affiants are named at upload
	// and the set is immutable afterwards, precisely because the page they are
	// printed on is hashed and signed. So the table can be honest about how
	// many people are on it, and the rects beneath it have not moved — the
	// layout still reserves six and the overlay still erases six, the last of
	// which are blank paper erasing to blank paper.
	layout.rects.signerRows.slice(0, Math.max(0, rowCount)).forEach(row => {
		const rowTop = row.name.y + row.name.height + cellInset
		let cellX = left
		columns.forEach((width: number) => {
			page.drawRectangle({
				x: cellX,
				y: rowTop - signerRowHeight,
				width,
				height: signerRowHeight,
				borderColor: RULE,
				borderWidth: style.ruleWidth,
			})
			cellX += width
		})
	})
}

/**
 * The notary card: commission marks on the left, the act on the right.
 *
 * The left half is drawn FULL at composition — seal, name, roll number, QR —
 * because that is who will notarize it and the signers are entitled to know.
 * The right half is the act and stays open: the ink slot is empty paper, and
 * the two status lines keep their printed labels with a blank rule after each.
 */
function drawNotaryCardV3(
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	layout: CertificateLayout,
	prefill: CertificatePrefill,
	budget: PrefilledBudget,
	style: CertificateStyle
) {
	const { left, contentWidth, notaryTop } = layout.bounds
	const { notaryCardHeight } = budget
	// v10's Rule I card is 216 × 108. The inherited budget card is 96 pt, so
	// the border grows to the seal's floor. v9 keeps the 96 pt card it was
	// composed with: the seal hangs 12 pt into the padding under it. v3–v8
	// have no electronic seal and keep the budget height.
	const cardHeight =
		layout.version >= 10 && layout.electronicSeal
			? Math.max(notaryCardHeight, notaryTop - layout.electronicSeal.y)
			: notaryCardHeight
	const bottom = notaryTop - cardHeight
	const middle = left + contentWidth / 2

	box(page, { x: left, y: bottom, width: contentWidth, height: cardHeight }, style.ruleWidth)
	page.drawLine({
		start: { x: middle, y: bottom },
		end: { x: middle, y: notaryTop },
		thickness: style.ruleWidth,
		color: RULE,
	})

	// Scannable from upload, pointing at the verification portal. The act
	// whites this square out and redraws it with the document's coded link.
	// v9 draws that symbol inside the Rule I seal instead, so a second QR
	// here would sit under the seal's own code.
	if (!layout.electronicSeal) qrAt(page, layout.rects.notaryQr, prefill.verifyBaseUrl)

	// The two status lines.
	//
	// Each VALUE already carries its own label — "Digitally signed on 27
	// October 2026 …", "IP Geolocation: Southern Manila District, …" — because
	// the overlay erases the whole rect at the act and redraws the complete
	// line. So the printed label is chrome for an EMPTY line only: drawing it
	// as well as the value puts "Digitally signed on" on the page twice,
	// overlapping itself, which is exactly what the first version of this did.
	const status: Array<[Rect, string, string]> = [
		[layout.rects.signedStamp, "Digitally signed on", prefill.signedStamp],
		[layout.rects.ipLocation, "IP Geolocation:", prefill.ipLocation],
	]
	for (const [rect, label, value] of status) {
		if (value) continue
		const metaFont = faceFor(fonts, style.metaLine)
		const labelWidth = metaFont.widthOfTextAtSize(label, style.metaLine.size)
		page.drawText(label, {
			x: rect.x,
			y: rect.y + 2.5,
			size: style.metaLine.size,
			font: metaFont,
			color: INK,
		})
		blankRule(page, rect, labelWidth + 3)
	}
}

/**
 * The commission table frame (+ empty-row labels when unclaimed).
 *
 * When `detailValues` is set, row heights follow wrapped values and labels are
 * left to {@link drawNotaryBlockValues} so compose and resolve share one stack.
 * Empty tables keep the fixed single-line chrome.
 */
function drawDetailsV3(
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	layout: CertificateLayout,
	budget: PrefilledBudget,
	style: CertificateStyle,
	detailValues: string[] | null = null
) {
	const { left, detailsTop } = layout.bounds
	const { detailsHeaderHeight, detailsWidthFraction, detailsRowHeight } = budget
	const width = layout.bounds.contentWidth * detailsWidthFraction
	const rowsTop = detailsTop - detailsHeaderHeight

	const faces = {
		regular: fonts.helvetica,
		bold: fonts.helveticaBold,
		serifRegular: fonts.times,
		serifBold: fonts.timesBold,
	}
	const stacked =
		detailValues && layout.rects.notaryDetailRows.length > 0
			? stackNotaryDetailRows(layout, detailValues, faces)
			: null
	const bottom = stacked
		? stacked[stacked.length - 1]!.valueRect.y
		: (layout.rects.notaryDetailRows[layout.rects.notaryDetailRows.length - 1]?.y ??
			rowsTop - CERTIFICATE_DETAIL_LABELS.length * detailsRowHeight)

	box(page, { x: left, y: bottom - 3, width, height: detailsTop - bottom + 3 }, style.ruleWidth)
	// The reference has no header band over the commission rows: the box's own
	// frame is the whole chrome, and the nine printed labels speak for
	// themselves. v3/v4 draw one, so this is version-split like the rest.
	if (style.detailsHeaderBand) {
		page.drawRectangle({
			x: left,
			y: rowsTop,
			width,
			height: detailsHeaderHeight,
			color: HEADER_FILL,
			borderColor: RULE,
			borderWidth: style.ruleWidth,
		})
		page.drawText("NOTARY DETAILS", {
			x: left + 6,
			y: detailsTop - 12,
			size: 6.5,
			font: fonts.helveticaBold,
			color: INK,
		})
	}

	// Claimed path: labels come with the values so wrap shifts stay aligned.
	if (stacked) return

	const labelFont = faceFor(fonts, style.detailLabel)
	const labelRoom = Math.max(0, rectLabelRoom(layout) - 8)
	CERTIFICATE_DETAIL_LABELS.forEach((label, index) => {
		const rect = layout.rects.notaryDetailRows[index]
		if (!rect) return
		const text = fitChrome(fonts.clean(`${label}:`), labelFont, style.detailLabel.size, labelRoom)
		page.drawText(text, {
			x: left + 6,
			y: rect.y + 2.5,
			size: style.detailLabel.size,
			font: labelFont,
			color: INK,
		})
	})
}

/**
 * The ENB / eDST / verification column.
 *
 * The ENB slot and the eDST box stay empty: the register assigns the entry at
 * the act, and the eDST status is declared there. The verification QR is drawn
 * with the landing page, like the card's.
 */
function drawEnbColumnV3(
	page: PDFPage,
	fonts: CertificateTemplateFonts,
	layout: CertificateLayout,
	prefill: CertificatePrefill,
	budget: PrefilledBudget,
	style: CertificateStyle
) {
	const { detailsTop } = layout.bounds
	const { enbBoxHeight, pad } = budget
	const enb = layout.rects.enb
	const columnX = enb.x - pad
	const columnWidth = enb.width + pad * 2

	box(
		page,
		{ x: columnX, y: detailsTop - enbBoxHeight, width: columnWidth, height: enbBoxHeight },
		style.ruleWidth
	)
	drawStyledChrome(page, fonts, style.enbHeading, "ENB Document Entry No.", {
		x: columnX + pad,
		y: detailsTop - 13,
		width: columnWidth - pad * 2,
	})
	drawStyledChrome(page, fonts, style.enbCaption, "Doc No. · Page No. · Month No. · Series Year", {
		x: columnX + pad,
		y: detailsTop - 24,
		width: columnWidth - pad * 2,
	})

	// The RESERVED register entry, printed by `drawCertificateActValues`. A
	// blank rule only when nothing was reserved — the blank path, whose entry
	// is allocated at the act like it always was.
	if (!prefill.enbEntry) blankRule(page, enb)

	drawEdstChrome(page, layout, prefill, style)

	drawStyledChrome(page, fonts, style.verifyLabel, "ENP Document Verification", {
		x: layout.rects.verifyQr.x - 20,
		y: layout.rects.verifyQr.y + layout.rects.verifyQr.height + 5,
		width: layout.rects.verifyQr.width + 40,
	})
	qrAt(page, layout.rects.verifyQr, prefill.verifyBaseUrl)
}

/**
 * The eDST box's chrome — its border, and on v6 the rule across it.
 *
 * Three behaviours, split by what the LAYOUT reserved rather than by version
 * number, so each version keeps drawing exactly what its sealed bytes contain:
 *
 *  - **v6** draws ONE box around the header band and the detail area together,
 *    with a rule between them. That is what the reference does, measured: a
 *    56.6pt box with a 0.75pt rule 21.1pt down.
 *  - **v5** draws two stacked boxes — the header slot and an empty second box —
 *    which is what it guessed before the measurement, and what its documents
 *    have in bytes that are hashed and CAdES-signed.
 *  - **v1-v4** box the slot only as a placeholder for an undeclared status.
 *
 * ## Why v6's border is drawn OUTSIDE the rects
 *
 * `box` strokes centred on the rect it is given, so a border drawn at a rect
 * the act erases loses its inner half: the act's white-out covers exactly the
 * layout's rect, and the surviving outer half comes back at half weight. v6
 * expands the box by half a stroke so the border lands strictly outside both
 * erase regions, and places the rule in the `edstRuleWidth` gap the layout
 * leaves between them. Nothing the act erases touches either.
 */
function drawEdstChrome(
	page: PDFPage,
	layout: CertificateLayout,
	prefill: CertificatePrefill,
	style: CertificateStyle
) {
	const header = layout.rects.edst
	const details = layout.rects.edstDetails

	if (details) {
		const half = style.containerWidth / 2
		box(
			page,
			{
				x: header.x - half,
				y: details.y - half,
				width: header.width + style.containerWidth,
				height: header.y + header.height - details.y + style.containerWidth,
			},
			style.containerWidth
		)
		// The rule sits in the gap the layout leaves: from the header rect's
		// bottom edge down to the detail rect's top edge.
		const ruleY = details.y + details.height + style.ruleWidth / 2
		page.drawLine({
			start: { x: header.x, y: ruleY },
			end: { x: header.x + header.width, y: ruleY },
			thickness: style.ruleWidth,
			color: RULE,
		})
		return
	}

	if (style.edst.align === "center") {
		box(page, header, style.ruleWidth)
		const second = CERTIFICATE_V5.edstSecondBoxHeight
		box(
			page,
			{ x: header.x, y: header.y - second, width: header.width, height: second },
			style.ruleWidth
		)
		return
	}

	if (!prefill.edstLabel) box(page, header, 0.5)
}
