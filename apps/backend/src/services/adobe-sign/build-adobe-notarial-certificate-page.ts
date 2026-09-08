import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib"
import QRCode from "qrcode"

import { PH_SUPREME_COURT_SEAL_PNG_BASE64 } from "@/assets/ph-supreme-court-seal"
import {
	buildDoconchainCommissionStatusUrl,
	formatDcMcleComplianceNote,
	formatDcPtrOrMcleDate,
	formatDcRollDate,
	formatDcCommissionValidUntil,
	formatEnpSealName,
	isMcleExemptNote,
	resolveDoconchainMcleStampFields,
	resolveDoconchainModeOfNotarization,
	truncateSealField,
	type AppointmentSessionMode,
	type DoconchainEnpStampRow,
	type DoconchainNotarialBookStampFields,
} from "@/utils/build-doconchain-document-stamp"

/**
 * Generates the "Notarial Certificate" page for Adobe Sign-signed documents —
 * DocOnChain has always generated this page itself (server-side, from the
 * `document_stamp` JSON we send it — see build-doconchain-document-stamp.ts),
 * but Adobe Sign has no equivalent feature at all, so Adobe-signed documents
 * currently get no notarial-certificate page.
 *
 * Field set, labels, and layout are reproduced from a real DocOnChain-generated
 * certificate PDF (exact text positions/fonts/sizes extracted programmatically)
 * per an explicit instruction to add or delete nothing. The one intentional
 * exception is the "eDST PAID" box: on the real DocOnChain certificate every
 * value under it (Amount Paid / Transaction No. / Date & Time of Payment / ATC
 * Code / Document Type) is already blank today (no real BIR eDST integration
 * exists yet on either provider) — reproduced blank here too, matching what
 * DocOnChain actually renders right now rather than inventing values.
 *
 * The ENP's own signature (the box in the top-left corner, above their name)
 * is deliberately left un-drawn: on DocOnChain this is the ENP's live-plotted
 * signature captured during their normal signing/plotting flow, not a stored
 * image asset. Appending this page BEFORE the Adobe authoring/signing step
 * (see doconchain-project-provision.service.ts's createAdobeSignAgreementFromPdfFile)
 * lets the ENP plot their signature onto it themselves, the same way they
 * already do for the rest of the document.
 */

const PAGE_WIDTH = 595.3
const PAGE_HEIGHT = 841.9
const PAGE_CENTER_X = PAGE_WIDTH / 2

const LABEL_X = 115
const VALUE_X = 264.3
const VALUE_MAX_WIDTH = 530 - VALUE_X
const FIELD_FONT_SIZE = 10
const FIELD_LINE_HEIGHT = 12
const FIELD_ROW_GAP = 3.5

const BOX = { x: 189.46, yTop: 84.0, width: 216.38, height: 104.25 }
const SEAL_IMG = { x: 197.46, yTop: 93.0, size: 35.25 }
const COMMISSION_QR_IMG = { x: 362.59, yTop: 93.0, size: 35.25 }
const VERIFY_QR_IMG = { x: 180.65, yTop: 655.96, size: 80.63 }

export type AdobeNotarialCertificatePageArgs = {
	enp: DoconchainEnpStampRow
	sessionMode?: AppointmentSessionMode | null
	modeOfNotarization?: string
	notarialBook?: DoconchainNotarialBookStampFields
	/** Registry act number backing the notarial book entry — encoded into the "Document Verification" QR. */
	verifyActNumber?: string | null
	publicAppUrl?: string | null
}

/** Converts a y-coordinate measured from the TOP of the page (as extracted from the
 *  reference PDF) into a pdf-lib baseline y (measured from the BOTTOM of the page). */
function baselineY(yBottomOfTextFromTop: number, size: number): number {
	return PAGE_HEIGHT - yBottomOfTextFromTop + size * 0.2
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
	const words = text.split(/\s+/).filter(Boolean)
	if (!words.length) return [""]
	const lines: string[] = []
	let current = words[0] as string
	for (const word of words.slice(1)) {
		const candidate = `${current} ${word}`
		if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
			current = candidate
		} else {
			lines.push(current)
			current = word
		}
	}
	lines.push(current)
	return lines
}

function drawCentered(
	page: PDFPage,
	text: string,
	font: PDFFont,
	size: number,
	yTopBottom: number
) {
	const width = font.widthOfTextAtSize(text, size)
	page.drawText(text, {
		x: PAGE_CENTER_X - width / 2,
		y: baselineY(yTopBottom, size),
		size,
		font,
		color: rgb(0, 0, 0),
	})
}

/** Centers each wrapped line on `centerX` (used for the box name, which is narrower than the page). */
function drawCenteredWrapped(
	page: PDFPage,
	text: string,
	font: PDFFont,
	size: number,
	firstLineYTopBottom: number,
	lineHeight: number,
	maxWidth: number,
	centerX: number
) {
	const lines = wrapText(text, font, size, maxWidth)
	lines.forEach((line, i) => {
		const width = font.widthOfTextAtSize(line, size)
		page.drawText(line, {
			x: centerX - width / 2,
			y: baselineY(firstLineYTopBottom + i * lineHeight, size),
			size,
			font,
			color: rgb(0, 0, 0),
		})
	})
}

type FieldRow = { label: string[]; value: string }

/** Same field set/order as DocOnChain's live-layout notary_info — see buildLiveNotaryInfo. */
function resolveFieldRows(args: {
	enp: DoconchainEnpStampRow
	sealName: string
	roll: string
	commission: string
	mode: string
}): FieldRow[] {
	const { enp, sealName, roll, commission, mode } = args
	const mcle = resolveDoconchainMcleStampFields(enp)
	const mcleNote = isMcleExemptNote(enp.mclePeriod)
		? mcle.MCLE_no_period
		: formatDcMcleComplianceNote(enp.mclePeriod) || mcle.MCLE_no_period

	return [
		{ label: ["ENP Name:"], value: sealName },
		{ label: ["Roll of Attorney's No:"], value: roll },
		{
			label: ["Commission No. & Validity of", "Commission:"],
			value: `${commission} & ${formatDcCommissionValidUntil(enp.commissionValidUntil)}`,
		},
		{
			label: ["PTR No. & Place of Issuance &", "Date of Issuance:"],
			value: `${enp.ptrNo?.trim() ?? ""} & ${enp.ptrLocation?.trim() ?? ""} & ${formatDcPtrOrMcleDate(enp.ptrDate)}`,
		},
		{ label: ["IBP Membership No.:"], value: enp.ibpNo?.trim() ?? "" },
		{ label: ["ENP's email address:"], value: enp.email?.trim() ?? "" },
		{ label: ["ENP's business address:"], value: enp.notaryAddress?.trim() ?? "" },
		{
			label: ["MCLE Compliance No. & Date", "& Compliance Note:"],
			value: `${mcle.MCLE_no} & ${mcle.MCLE_no_date_valid || mcle.MCLE_no_date} & ${mcleNote}`,
		},
		{ label: ["Mode of Electronic", "Notarization:"], value: mode },
	]
}

export async function buildAdobeNotarialCertificatePagePdf(
	args: AdobeNotarialCertificatePageArgs
): Promise<Buffer> {
	const { enp } = args
	const sealName = formatEnpSealName(enp)
	const roll = enp.rollNo?.trim() ?? ""
	const commission = enp.npnCommissionNo?.trim() ?? ""
	const mode = args.modeOfNotarization?.trim() || resolveDoconchainModeOfNotarization(args.sessionMode)

	const doc = await PDFDocument.create()
	const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
	const sans = await doc.embedFont(StandardFonts.Helvetica)
	const sansBold = await doc.embedFont(StandardFonts.HelveticaBold)
	const serif = await doc.embedFont(StandardFonts.TimesRoman)
	const serifBold = await doc.embedFont(StandardFonts.TimesRomanBold)

	// --- Top box: seal + ENP identity (serif) + commission QR. Signature area
	// (above the name, inside the box) is intentionally left blank for plotting. ---
	page.drawRectangle({
		x: BOX.x,
		y: PAGE_HEIGHT - BOX.yTop - BOX.height,
		width: BOX.width,
		height: BOX.height,
		borderColor: rgb(0, 0, 0),
		borderWidth: 1,
	})

	const sealPng = await doc.embedPng(Buffer.from(PH_SUPREME_COURT_SEAL_PNG_BASE64, "base64"))
	page.drawImage(sealPng, {
		x: SEAL_IMG.x,
		y: PAGE_HEIGHT - SEAL_IMG.yTop - SEAL_IMG.size,
		width: SEAL_IMG.size,
		height: SEAL_IMG.size,
	})

	const commissionQrUrl = buildDoconchainCommissionStatusUrl({
		publicAppUrl: args.publicAppUrl,
		commissionNo: commission,
		rollNo: roll,
	})
	const commissionQrPngBytes = await QRCode.toBuffer(commissionQrUrl, {
		type: "png",
		margin: 0,
		width: 280,
	})
	const commissionQrPng = await doc.embedPng(commissionQrPngBytes)
	page.drawImage(commissionQrPng, {
		x: COMMISSION_QR_IMG.x,
		y: PAGE_HEIGHT - COMMISSION_QR_IMG.yTop - COMMISSION_QR_IMG.size,
		width: COMMISSION_QR_IMG.size,
		height: COMMISSION_QR_IMG.size,
	})
	{
		const caption = "ENP Commission details"
		const size = 3
		const width = sans.widthOfTextAtSize(caption, size)
		page.drawText(caption, {
			x: COMMISSION_QR_IMG.x + COMMISSION_QR_IMG.size / 2 - width / 2,
			y: baselineY(136.1, size),
			size,
			font: sans,
			color: rgb(0, 0, 0),
		})
	}

	const boxCenterX = BOX.x + BOX.width / 2
	// Available width is the gap between the seal and the QR icon, not the full box —
	// the name sits between them, same as the reference certificate.
	const boxTextMaxWidth = COMMISSION_QR_IMG.x - (SEAL_IMG.x + SEAL_IMG.size) - 10
	drawCenteredWrapped(
		page,
		`Atty. ${sealName}`,
		serifBold,
		12,
		132.8,
		13.4,
		boxTextMaxWidth,
		boxCenterX
	)
	drawCentered(page, `Roll of Attorney's No.: ${roll}`, serif, 12, 158.8)
	drawCentered(page, "Electronic Notary Public", serifBold, 12, 172.8)
	drawCentered(page, "Republic of the Philippines", serifBold, 12, 186.8)

	// --- Title + repeated header block (sans) ---
	drawCentered(page, "Notarial Certificate", sansBold, 16, 264.9)
	drawCentered(page, `Atty. ${sealName}`, sansBold, 12, 305.8)
	drawCentered(page, `Roll of Attorney's No.: ${roll}`, sans, 12, 319.8)
	drawCentered(page, "Electronic Notary Public", sansBold, 12, 333.8)
	drawCentered(page, "Republic of the Philippines", sansBold, 12, 347.8)

	// --- Field list (label left, value right, both wrap independently) ---
	const rows = resolveFieldRows({ enp, sealName, roll, commission, mode })
	let cursorTop = 374.6 + FIELD_LINE_HEIGHT // first row's bottom-of-first-line, top-down
	for (const row of rows) {
		const valueLines = wrapText(row.value, sans, FIELD_FONT_SIZE, VALUE_MAX_WIDTH)
		const lineCount = Math.max(row.label.length, valueLines.length)

		row.label.forEach((line, i) => {
			page.drawText(line, {
				x: LABEL_X,
				y: baselineY(cursorTop + i * FIELD_LINE_HEIGHT, FIELD_FONT_SIZE),
				size: FIELD_FONT_SIZE,
				font: sans,
				color: rgb(0, 0, 0),
			})
		})
		valueLines.forEach((line, i) => {
			page.drawText(line, {
				x: VALUE_X,
				y: baselineY(cursorTop + i * FIELD_LINE_HEIGHT, FIELD_FONT_SIZE),
				size: FIELD_FONT_SIZE,
				font: sans,
				color: rgb(0, 0, 0),
			})
		})

		cursorTop += lineCount * FIELD_LINE_HEIGHT + FIELD_ROW_GAP
	}

	// --- Doc./Page/Book/Series + verification QR (left) ---
	const bookLines = [
		`Doc. No. ${truncateSealField(args.notarialBook?.docNo ?? "", 12)};`,
		`Page No. ${truncateSealField(args.notarialBook?.pageNo ?? "", 12)};`,
		`Book No. ${truncateSealField(args.notarialBook?.bookNo ?? "", 12)};`,
		`Series of ${truncateSealField(args.notarialBook?.seriesOf ?? "", 12)}`,
	]
	bookLines.forEach((line, i) => {
		page.drawText(line, {
			x: 102,
			y: baselineY(709.3 + 12 + i * 12, 9),
			size: 9,
			font: sans,
			color: rgb(0, 0, 0),
		})
	})

	const verifyCode = args.verifyActNumber?.trim() || args.notarialBook?.docNo?.trim() || ""
	const verifyUrl = (() => {
		const base = (args.publicAppUrl?.trim() || "https://quanbyit.com").replace(/\/$/, "")
		const path = `${base}/verify/document`
		if (!verifyCode) return path
		return `${path}?${new URLSearchParams({ code: verifyCode }).toString()}`
	})()
	const verifyQrPngBytes = await QRCode.toBuffer(verifyUrl, { type: "png", margin: 0, width: 400 })
	const verifyQrPng = await doc.embedPng(verifyQrPngBytes)
	page.drawImage(verifyQrPng, {
		x: VERIFY_QR_IMG.x,
		y: PAGE_HEIGHT - VERIFY_QR_IMG.yTop - VERIFY_QR_IMG.size,
		width: VERIFY_QR_IMG.size,
		height: VERIFY_QR_IMG.size,
	})
	{
		const caption = "Document Verification"
		const size = 9
		page.drawText(caption, {
			x: 177.5,
			y: baselineY(757.6, size),
			size,
			font: sans,
			color: rgb(0, 0, 0),
		})
	}

	// --- eDST box (right) — labels only; every value is blank on the real
	// DocOnChain certificate today (no BIR eDST integration yet on either
	// provider), reproduced blank here rather than invented. ---
	page.drawText("eDST PAID", {
		x: 342.7,
		y: baselineY(697.5, 9),
		size: 9,
		font: sansBold,
		color: rgb(0, 0, 0),
	})
	const edstLabels = [
		"Amount Paid:",
		"Transaction No.:",
		"Date & Time of Payment:",
		"ATC Code:",
		"Document Type:",
	]
	edstLabels.forEach((label, i) => {
		page.drawText(label, {
			x: 308.6,
			y: baselineY(709.5 + i * 12, 9),
			size: 9,
			font: sans,
			color: rgb(0, 0, 0),
		})
	})

	const bytes = await doc.save()
	return Buffer.from(bytes)
}
