import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib"

import type {
	AffidavitOfDiscrepancyData,
	AffidavitOfLossData,
	SwornAffidavitNameDiscrepancyData,
} from "../types"

// ── Layout constants ──────────────────────────────────────────────────────────
const PAGE_W = 612 // Letter width (pts)
const PAGE_H = 792 // Letter height (pts)
const MARGIN_H = 72 // 1-inch horizontal margin
const MARGIN_TOP = 72
const MARGIN_BOTTOM = 72
const CONTENT_W = PAGE_W - MARGIN_H * 2

const INK = rgb(0, 0, 0)
const MUTED = rgb(0.3, 0.3, 0.3)

const SIZE_SM = 9
const SIZE_BODY = 10
const SIZE_TITLE = 12

// ── Helpers ───────────────────────────────────────────────────────────────────
function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
	const words = text.split(" ")
	const lines: string[] = []
	let current = ""

	for (const word of words) {
		const test = current ? `${current} ${word}` : word
		if (font.widthOfTextAtSize(test, size) > maxWidth && current) {
			lines.push(current)
			current = word
		} else {
			current = test
		}
	}
	if (current) lines.push(current)
	return lines.length ? lines : [""]
}

/** Draws wrapped text and returns the new cursor y position. */
function drawParagraph(
	page: PDFPage,
	text: string,
	x: number,
	y: number,
	font: PDFFont,
	size: number,
	maxWidth: number,
	lineHeight: number,
	color = INK
): number {
	const lines = wrapText(text, font, size, maxWidth)
	for (const line of lines) {
		page.drawText(line, { x, y, size, font, color })
		y -= lineHeight
	}
	return y
}

/** Draws a centred heading. Returns the new y position. */
function drawCentred(
	page: PDFPage,
	text: string,
	y: number,
	font: PDFFont,
	size: number
): number {
	const textW = font.widthOfTextAtSize(text, size)
	const x = (PAGE_W - textW) / 2
	page.drawText(text, { x, y, size, font, color: INK })
	return y - size * 1.6
}

/** Returns a blank field representation. */
const f = (value: string, fallback = "_____________") =>
	value.trim() ? value : fallback

// ── Affidavit of Loss ─────────────────────────────────────────────────────────
export async function exportAffidavitOfLoss(data: AffidavitOfLossData): Promise<void> {
	const pdf = await PDFDocument.create()
	const regular = await pdf.embedFont(StandardFonts.TimesRoman)
	const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)
	const italic = await pdf.embedFont(StandardFonts.TimesRomanItalic)

	const page = pdf.addPage([PAGE_W, PAGE_H])
	const LH = SIZE_BODY * 1.55
	const LH_SM = SIZE_SM * 1.5
	let y = PAGE_H - MARGIN_TOP
	const x = MARGIN_H
	const indentX = x + 28

	// Header
	page.drawText("REPUBLIC OF THE PHILIPPINES", { x, y, size: SIZE_SM, font: bold, color: INK })
	y -= LH_SM
	page.drawText(`CITY OF ${f(data.city, "_______________")}`, { x, y, size: SIZE_SM, font: regular, color: INK })
	page.drawText(") S.S.", { x: x + 200, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM * 2.5

	// Title
	y = drawCentred(page, "AFFIDAVIT OF LOSS", y, bold, SIZE_TITLE)
	y -= LH * 0.5

	// Body paragraph 1
	const para1 = `I, ${f(data.affiantName)}, of legal age, ${f(data.legalAge, "__")}, and residing at ${f(data.address)} after having been duly sworn to according to law hereby depose and state:`
	y = drawParagraph(page, para1, x, y, regular, SIZE_BODY, CONTENT_W, LH)
	y -= LH * 0.5

	// Numbered paragraphs
	const items = [
		`That I am the owner of a ${f(data.itemDescription)};`,
		`That on the ${f(data.dateDay, "__")}th of ${f(data.dateMonth, "_____________")}, 20${f(data.dateYear, "__")}, ${f(data.lossCircumstances, "___________________________________________________________")};`,
		`That after diligent search ${f(data.searchDescription)}, my ${f(data.itemType, "______________")} was nowhere to be found anymore;`,
		`That I am executing this affidavit in order to attest to the truth of the foregoing circumstances and for the purpose of reporting the loss to the ${f(data.reportingTo)}.`,
	]

	for (let i = 0; i < items.length; i++) {
		const numText = `${i + 1}. `
		page.drawText(numText, { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
		y = drawParagraph(page, items[i]!, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
		y -= LH * 0.4
	}

	y -= LH

	// IN WITNESS WHEREOF
	const witnessText = `IN WITNESS WHEREOF, I have hereunto set my hand this ${f(data.witnessDay, "___")} day of ${f(data.witnessMonth, "_______")}, 20${f(data.witnessYear, "__")} at the City of ${f(data.witnessCity, "_______________")}.`
	y = drawParagraph(page, witnessText, x, y, italic, SIZE_BODY, CONTENT_W, LH)
	y -= LH * 3

	// Signature lines
	const sigColW = CONTENT_W / 2
	page.drawLine({ start: { x, y }, end: { x: x + sigColW - 20, y }, thickness: 0.75, color: MUTED })
	page.drawLine({ start: { x: x + sigColW + 20, y }, end: { x: x + CONTENT_W, y }, thickness: 0.75, color: MUTED })
	y -= LH_SM
	page.drawText("Affiant", { x: x + 20, y, size: SIZE_SM, font: regular, color: INK })
	page.drawText("Affiant", { x: x + sigColW + 40, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH * 2

	// Subscribed
	const subText = `SUBSCRIBED AND SWORN to before me this ${f(data.swornDay, "__")} day of ${f(data.swornMonth, "_____________")} 20${f(data.swornYear, "__")}, affiant exhibited a competent proof of their Identity:`
	y = drawParagraph(page, subText, x, y, regular, SIZE_BODY, CONTENT_W, LH)
	y -= LH

	page.drawText("Govt. Issued I.D.", { x: x + 50, y, size: SIZE_SM, font: bold, color: INK })
	page.drawText("Valid Until", { x: x + 250, y, size: SIZE_SM, font: bold, color: INK })
	y -= LH * 2.5

	// ID lines
	const idStartX = x + 20
	const idEndX = x + 180
	const dateStartX = x + 220
	const dateEndX = x + 320
	for (let i = 0; i < 3; i++) {
		page.drawLine({ start: { x: idStartX, y }, end: { x: idEndX, y }, thickness: 0.5, color: MUTED })
		page.drawLine({ start: { x: dateStartX, y }, end: { x: dateEndX, y }, thickness: 0.5, color: MUTED })
		y -= LH * 1.8
	}

	await downloadPdf(pdf, `affidavit-of-loss-${Date.now()}.pdf`)
}

// ── Affidavit of Discrepancy ──────────────────────────────────────────────────
export async function exportAffidavitOfDiscrepancy(data: AffidavitOfDiscrepancyData): Promise<void> {
	const pdf = await PDFDocument.create()
	const regular = await pdf.embedFont(StandardFonts.TimesRoman)
	const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)
	const italic = await pdf.embedFont(StandardFonts.TimesRomanItalic)

	const page = pdf.addPage([PAGE_W, PAGE_H])
	const LH = SIZE_BODY * 1.55
	const LH_SM = SIZE_SM * 1.5
	let y = PAGE_H - MARGIN_TOP
	const x = MARGIN_H
	const indentX = x + 28

	// Title
	y = drawCentred(page, "AFFIDAVIT OF DISCREPANCY", y, bold, SIZE_TITLE)
	y = drawCentred(page, "(ONE AND THE SAME PERSON)", y, bold, SIZE_SM + 1)
	y -= LH

	// Opening paragraph
	const civilStatusText =
		data.civilStatus === "married" ? `single/married to ${f(data.spouseName)}` : "single"
	const para1 = `I, ${f(data.affiantName)}, Filipino, ${civilStatusText}, of legal age, with address at ${f(data.address)}, after having been duly sworn to in accordance with law hereby depose and say:`
	y = drawParagraph(page, para1, x, y, regular, SIZE_BODY, CONTENT_W, LH)
	y -= LH

	// Document items (dynamic)
	const docs = data.documents.length > 0 ? data.documents : [{ type: "", issuedOn: "", issuedAt: "", valueShown: "" }]
	const dtype = f(data.discrepancyType, "[discrepancy type]")
	for (let i = 0; i < docs.length; i++) {
		const doc = docs[i]!
		page.drawText(`${i + 1})`, { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
		const docText = i === 0
			? `The ${f(doc.type)} issued on ${f(doc.issuedOn)} at ${f(doc.issuedAt)} indicates my ${dtype} as ${f(doc.valueShown)}.`
			: `On the other hand, in the ${f(doc.type)} issued on ${f(doc.issuedOn)} at ${f(doc.issuedAt)}, my ${dtype} is indicated as ${f(doc.valueShown)}.`
		y = drawParagraph(page, docText, indentX + 20, y, regular, SIZE_BODY, CONTENT_W - 48, LH)
		y -= LH * 0.5
	}

	// Closing items
	const closingNum = docs.length + 1
	const execNum = docs.length + 2
	page.drawText(`${closingNum})`, { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	page.drawText("Both names/documents pertain to one and the same person.", { x: indentX + 20, y, size: SIZE_BODY, font: regular, color: INK })
	y -= LH * 1.5

	page.drawText(`${execNum})`, { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item4 = "I am executing this affidavit to attest to the truth and for whatever legal purposes it may serve."
	y = drawParagraph(page, item4, indentX + 20, y, regular, SIZE_BODY, CONTENT_W - 48, LH)
	y -= LH * 2

	// IN WITNESS WHEREOF
	const witnessText = `IN WITNESS WHEREOF, I hereby affix my signature this ${f(data.signatureDate)} at the ${f(data.signatureCity)}.`
	y = drawParagraph(page, witnessText, x, y, italic, SIZE_BODY, CONTENT_W, LH)
	y -= LH * 3

	// Signature line
	const sigLineX = x + CONTENT_W / 2 - 40
	page.drawLine({ start: { x: sigLineX, y }, end: { x: sigLineX + 160, y }, thickness: 0.75, color: MUTED })
	y -= LH_SM
	page.drawText("Signature of Affiant over Printed Name", { x: sigLineX - 10, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH * 1.5

	// Venue lines
	page.drawLine({ start: { x, y }, end: { x: x + 120, y }, thickness: 0.5, color: MUTED })
	page.drawText("   ) S.S.", { x: x + 120, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM
	page.drawLine({ start: { x, y }, end: { x: x + 120, y }, thickness: 0.5, color: MUTED })
	page.drawText("   )", { x: x + 120, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM
	page.drawLine({ start: { x, y }, end: { x: x + 120, y }, thickness: 0.5, color: MUTED })
	page.drawText("   )", { x: x + 120, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH * 1.5

	// Subscribed
	const subText = `SUBSCRIBED AND SWORN to before me this ${f(data.swornDate)} at the ${f(data.swornAt)}, affiant having exhibited to me his/her ${f(data.passportNo)} passport no. ${f(data.passportIssuedIn)} issued in ${f(data.passportIssuedOn)} on ${f(data.validUntil)} and valid until ${f(data.validUntil)}.`
	y = drawParagraph(page, subText, x, y, regular, SIZE_BODY, CONTENT_W, LH)
	y -= LH * 1.5

	// Notarial footer
	page.drawText(`Date: ${f(data.notaryDate, "_____________")}`, { x, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM
	page.drawText(`Service No.: ${f(data.serviceNo, "_______")}`, { x, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM
	page.drawText(`O.R. No.: ${f(data.orNo, "_______")}`, { x, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM
	page.drawText(`Fee Paid: ${f(data.feePaid, "_______")}`, { x, y, size: SIZE_SM, font: regular, color: INK })

	page.drawText("Consul of the Republic of the Philippines", {
		x: PAGE_W - MARGIN_H - 240,
		y: y + LH_SM * 2,
		size: SIZE_SM,
		font: bold,
		color: INK,
	})

	await downloadPdf(pdf, `affidavit-of-discrepancy-${Date.now()}.pdf`)
}

// ── Sworn Affidavit of Name Discrepancy ──────────────────────────────────────
export async function exportSwornAffidavitNameDiscrepancy(
	data: SwornAffidavitNameDiscrepancyData
): Promise<void> {
	const pdf = await PDFDocument.create()
	const regular = await pdf.embedFont(StandardFonts.TimesRoman)
	const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)
	const italic = await pdf.embedFont(StandardFonts.TimesRomanItalic)
	const boldItalic = await pdf.embedFont(StandardFonts.TimesRomanBoldItalic)

	const page = pdf.addPage([PAGE_W, PAGE_H])
	const LH = SIZE_BODY * 1.55
	const LH_SM = SIZE_SM * 1.5
	let y = PAGE_H - MARGIN_TOP
	const x = MARGIN_H
	const indentX = x + 28

	// Header
	page.drawText("Republic of the Philippines", { x, y, size: SIZE_SM, font: regular, color: INK })
	page.drawText(`City of ${f(data.city, "_______________")}`, { x, y: y - LH_SM, size: SIZE_SM, font: regular, color: INK })
	page.drawText(`${f(data.province, "_______________")} ) S.S.`, { x, y: y - LH_SM * 2, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM * 4

	// Title
	y = drawCentred(page, "SWORN AFFIDAVIT OF NAME DISCREPANCY", y, bold, SIZE_TITLE)
	y -= LH * 0.5

	// Opening
	const civilText = data.civilStatus === "married" ? "single/married" : data.civilStatus || "single/married"
	const para1 = `I, ${f(data.affiantName)}, of legal age, ${civilText}, Filipino citizen, residing at ${f(data.address)}, after having duly sworn to in accordance with law, do hereby depose and say that:`
	y = drawParagraph(page, para1, x, y, regular, SIZE_BODY, CONTENT_W, LH)
	y -= LH

	// Item 1
	page.drawText("1.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item1 = `When I/He/She received the ${f(data.companyName, "Name of Stocks")} Stock Certificate No. ${f(data.stockCertificateNo)}, my/his/her name appeared as ${f(data.nameAppearedAs)}, whereas in all my/his/her documents and other records ${f(data.recordsName)}.`
	y = drawParagraph(page, item1, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.5

	// Item 2
	page.drawText("2.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	y = drawParagraph(page, f(data.explanation2, "[Provide additional explanation here]"), indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.5

	// Item 3
	page.drawText("3.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	y = drawParagraph(page, f(data.explanation3, "[Provide additional explanation here]"), indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.5

	// Item 4
	page.drawText("4.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item4 = `I am executing this Affidavit to attest to the fact that the names ${f(data.name1, "Name1")}, ${f(data.name2, "Name2")}, and ${f(data.name3, "Name3")}, refers to one and the same person.`
	y = drawParagraph(page, item4, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.5

	// Item 5
	page.drawText("5.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item5 = `I hereby further agree and undertake to hold free and harmless and to indemnify ${f(data.companyName, "Name of Stocks")}, its stock transfer agent ${f(data.companyName, "____________________")}, and their respective directors, officers and employees, of any and all claims, damages, charges, expenses, and liabilities of whatever nature that may arise from or in connection with the processing of stock-related transactions.`
	y = drawParagraph(page, item5, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.5

	// Item 6
	page.drawText("6.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	page.drawText("Finally, I am executing this Affidavit to attest to the truth of the foregoing statements and for all legal intents and purposes it may serve.", { x: indentX + 16, y, size: SIZE_BODY, font: regular, color: INK })
	y -= LH * 2

	// IN WITNESS WHEREOF
	const witnessText = `IN WITNESS WHEREOF, I have hereunto affixed my signature this ${f(data.signDay, "____")} day of ${f(data.signMonth, "_______")}, 20${f(data.signYear, "__")} at ${f(data.signCity)}.`
	y = drawParagraph(page, witnessText, x, y, italic, SIZE_BODY, CONTENT_W, LH)
	y -= LH * 3

	// Affiant signature
	const sigLineX = x + CONTENT_W / 2 - 40
	page.drawLine({ start: { x: sigLineX, y }, end: { x: sigLineX + 160, y }, thickness: 0.75, color: MUTED })
	y -= LH_SM
	page.drawText("Affiant", { x: sigLineX + 55, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH * 1.5

	// Subscribed
	const subText = `SUBSCRIBED AND SWORN to before me this ${f(data.swornDate)} at ${f(data.swornAt)}, Philippines.`
	y = drawParagraph(page, subText, x, y, regular, SIZE_BODY, CONTENT_W, LH)
	y -= LH * 2

	await downloadPdf(pdf, `sworn-affidavit-name-discrepancy-${Date.now()}.pdf`)
}

// ── Download helper ───────────────────────────────────────────────────────────
async function downloadPdf(pdf: PDFDocument, filename: string): Promise<void> {
	const bytes = await pdf.save()
	const blob = new Blob([bytes], { type: "application/pdf" })
	const url = URL.createObjectURL(blob)
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.download = filename
	anchor.click()
	URL.revokeObjectURL(url)
}
