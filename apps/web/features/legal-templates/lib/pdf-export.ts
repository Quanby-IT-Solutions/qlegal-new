import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib"

import type {
	AffidavitOfDesistanceData,
	AffidavitOfDiscrepancyData,
	AffidavitOfLossData,
	AffidavitOfUndertakingData,
	AffidavitOfUndertakingWithMinorData,
	SwornAffidavitNameDiscrepancyData,
	SwornStatementAssetsLiabilitiesNetWorthData,
} from "../types"
import { defaultSwornStatementAssetsLiabilitiesNetWorth } from "../types"

// ── Layout constants ──────────────────────────────────────────────────────────
const PAGE_W = 612 // Letter width (pts)
const PAGE_H = 792 // Letter height (pts)
const MARGIN_H = 72 // 1-inch horizontal margin
const MARGIN_TOP = 72
const MARGIN_BOTTOM = 108 // 1.5-inch footer space from body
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

	const explanations = data.explanations.length > 0 ? data.explanations : [""]
	for (const [index, explanation] of explanations.entries()) {
		page.drawText(`${index + 2}.`, { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
		y = drawParagraph(page, f(explanation), indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
		y -= LH * 0.5
	}

	const namesItemNumber = explanations.length + 2
	const indemnityItemNumber = namesItemNumber + 1
	const closingItemNumber = namesItemNumber + 2

	// Name variants item
	page.drawText(`${namesItemNumber}.`, { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item4 = `I am executing this Affidavit to attest to the fact that the names ${f(data.name1, "Name1")}, ${f(data.name2, "Name2")}, and ${f(data.name3, "Name3")}, refers to one and the same person.`
	y = drawParagraph(page, item4, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.5

	// Indemnity item
	page.drawText(`${indemnityItemNumber}.`, { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item5 = `I hereby further agree and undertake to hold free and harmless and to indemnify ${f(data.companyName, "Name of Stocks")}, its stock transfer agent ${f(data.companyName, "____________________")}, and their respective directors, officers and employees, of any and all claims, damages, charges, expenses, and liabilities of whatever nature that may arise from or in connection with the processing of stock-related transactions.`
	y = drawParagraph(page, item5, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.5

	// Closing item
	page.drawText(`${closingItemNumber}.`, { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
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

// ── Affidavit of Undertaking ─────────────────────────────────────────────────
export async function exportAffidavitOfUndertaking(
	data: AffidavitOfUndertakingData
): Promise<void> {
	const pdf = await PDFDocument.create()
	const regular = await pdf.embedFont(StandardFonts.TimesRoman)
	const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)

	const LH = SIZE_BODY * 1.55
	const LH_SM = SIZE_SM * 1.5
	const x = MARGIN_H
	const indentX = x + 28

	let page = pdf.addPage([PAGE_W, PAGE_H])
	let y = PAGE_H - MARGIN_TOP

	const persons = data.personNames.length > 0 ? data.personNames : [""]
	const rows =
		data.paymentRows.length > 0
			? data.paymentRows
			: [{ name: "", amount: "", paymentDue: "" }]

	page.drawText("LUC FORM NO. 2", { x, y, size: SIZE_SM, font: bold, color: INK })
	y -= LH_SM
	page.drawText("SERIES OF 2002", { x, y, size: SIZE_SM, font: bold, color: INK })
	y -= LH_SM * 2

	page.drawText("REPUBLIC OF THE PHILIPPINES", { x, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM
	page.drawText(`MUNICIPALITY OF ${f(data.municipality)}`, { x, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM
	page.drawText(`PROVINCE OF ${f(data.province)} ) S.S.`, { x, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH * 2

	y = drawCentred(page, "AFFIDAVIT OF UNDERTAKING", y, bold, SIZE_TITLE)
	y -= LH * 0.5

	const opening = `I, ${f(data.affiantName)}, of legal age, citizen of the ${f(data.citizenship, "Philippines")}, ${f(data.civilStatus, "single")}, with residence address at ${f(data.address)}, having been duly sworn in accordance with law, hereby depose and say that:`
	y = drawParagraph(page, opening, x, y, regular, SIZE_BODY, CONTENT_W, LH)
	y -= LH * 0.5

	page.drawText("1.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item1 = `I am the owner/authorized representative of the owner(s) of the ${f(data.parcelCount, "____")} parcel(s) of land subject to an application for conversion.`
	y = drawParagraph(page, item1, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.4

	page.drawText("2.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item2 = "The land subject of my application for conversion has no vertical or horizontal development of any kind that is related to any non-agricultural use."
	y = drawParagraph(page, item2, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.4

	page.drawText("3.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item3 = "I undertake to post a bond to guarantee the present status of the land and my obligations under this application."
	y = drawParagraph(page, item3, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.7

	page.drawText("4.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item4 = "The total number of farmers, agricultural lessees, share tenants, farmworkers, actual tillers, occupants, or others directly working on the land is:"
	y = drawParagraph(page, item4, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)

	page.drawText(`[ ${data.personsMode === "none" ? "x" : " "} ] None`, {
		x: indentX + 16,
		y,
		size: SIZE_BODY,
		font: regular,
		color: INK,
	})
	y -= LH

	page.drawText(
		`[ ${data.personsMode === "with-persons" ? "x" : " "} ] ${f(data.personsCount, "_____")} persons. Their names are:`,
		{ x: indentX + 16, y, size: SIZE_BODY, font: regular, color: INK }
	)
	y -= LH * 0.8

	if (data.personsMode === "with-persons") {
		for (const name of persons) {
			if (y < MARGIN_BOTTOM + 120) {
				page = pdf.addPage([PAGE_W, PAGE_H])
				y = PAGE_H - MARGIN_TOP
			}
			page.drawLine({
				start: { x: indentX + 20, y },
				end: { x: PAGE_W - MARGIN_H, y },
				thickness: 0.5,
				color: MUTED,
			})
			if (name.trim()) {
				page.drawText(name, {
					x: indentX + 22,
					y: y + 2,
					size: SIZE_SM,
					font: regular,
					color: INK,
				})
			}
			y -= LH_SM * 1.35
		}
	}

	if (y < MARGIN_BOTTOM + 240) {
		page = pdf.addPage([PAGE_W, PAGE_H])
		y = PAGE_H - MARGIN_TOP
	}

	page.drawText("5.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item5 = "I/we paid (or undertake to pay) disturbance compensation to the following persons at the following amounts and schedule of payments:"
	y = drawParagraph(page, item5, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.4

	const tableX = x
	const tableW = CONTENT_W
	const col1W = tableW * 0.4
	const col2W = tableW * 0.27
	const col3W = tableW - col1W - col2W
	const rowH = 20

	const drawTableHeader = () => {
		page.drawRectangle({ x: tableX, y: y - rowH, width: tableW, height: rowH, borderColor: INK, borderWidth: 0.8 })
		page.drawLine({ start: { x: tableX + col1W, y }, end: { x: tableX + col1W, y: y - rowH }, thickness: 0.8, color: INK })
		page.drawLine({ start: { x: tableX + col1W + col2W, y }, end: { x: tableX + col1W + col2W, y: y - rowH }, thickness: 0.8, color: INK })
		page.drawText("NAME", { x: tableX + 6, y: y - 14, size: SIZE_SM, font: bold, color: INK })
		page.drawText("Amount", { x: tableX + col1W + 6, y: y - 14, size: SIZE_SM, font: bold, color: INK })
		page.drawText("Payment Due", { x: tableX + col1W + col2W + 6, y: y - 14, size: SIZE_SM, font: bold, color: INK })
		y -= rowH
	}

	drawTableHeader()

	for (const row of rows) {
		if (y < MARGIN_BOTTOM + rowH + 8) {
			page = pdf.addPage([PAGE_W, PAGE_H])
			y = PAGE_H - MARGIN_TOP
			drawTableHeader()
		}

		page.drawRectangle({ x: tableX, y: y - rowH, width: tableW, height: rowH, borderColor: INK, borderWidth: 0.8 })
		page.drawLine({ start: { x: tableX + col1W, y }, end: { x: tableX + col1W, y: y - rowH }, thickness: 0.8, color: INK })
		page.drawLine({ start: { x: tableX + col1W + col2W, y }, end: { x: tableX + col1W + col2W, y: y - rowH }, thickness: 0.8, color: INK })

		if (row.name.trim()) {
			page.drawText(row.name, { x: tableX + 6, y: y - 14, size: SIZE_SM, font: regular, color: INK })
		}
		if (row.amount.trim()) {
			page.drawText(row.amount, { x: tableX + col1W + 6, y: y - 14, size: SIZE_SM, font: regular, color: INK })
		}
		if (row.paymentDue.trim()) {
			page.drawText(row.paymentDue, { x: tableX + col1W + col2W + 6, y: y - 14, size: SIZE_SM, font: regular, color: INK })
		}

		y -= rowH
	}

	const ensureSpace = (needed: number) => {
		if (y < MARGIN_BOTTOM + needed) {
			page = pdf.addPage([PAGE_W, PAGE_H])
			y = PAGE_H - MARGIN_TOP
		}
	}

	y -= LH
	ensureSpace(320)

	page.drawText("6.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item6 = `I/we erected ${f(data.billboardCount, "_______")} (number) of billboard(s) and undertake not to remove, deface, nor destroy said billboard(s), and that I/we shall repair or replace the same when damaged, until after the approving authority disposes of the application with finality.`
	y = drawParagraph(page, item6, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.5

	page.drawText("7.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item7 = "I/we have not commenced any action or filed any claim involving the land subject of my/our application for conversion in any court, tribunal or quasi-judicial agency. To the best of my/our knowledge, no such other action or claim is pending therein. I/we have knowledge of any controversy or proceeding involving the said parcel of land(s) or the rights of person over its possession and entitlement to its fruits or rights thereto as beneficiary, the determination of which is filed before any tribunal, court, the DAR or any other agency."
	y = drawParagraph(page, item7, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.5

	page.drawText("8.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item8 = "With this instrument, I/we authorize the DAR to forfeit the bond in paragraph \"3\" of this affidavit the moment the DAR finds, upon proper notice, that there is development within the area, undertaken either before or after the filing of the present conversion application that is related to any non-agricultural use before the issuance of a conversion order."
	y = drawParagraph(page, item8, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 1.5

	ensureSpace(220)

	const witness = "IN WITNESS WHEREOF, we hereunto affix our signatures on the date and in the place indicated below."
	y = drawParagraph(page, witness, x, y, regular, SIZE_BODY, CONTENT_W, LH)
	y -= LH * 0.8

	const sigX = PAGE_W - MARGIN_H - 220
	page.drawLine({ start: { x: sigX, y }, end: { x: sigX + 180, y }, thickness: 0.8, color: INK })
	y -= LH_SM
	page.drawText("LANDOWNER/APPLICANT", { x: sigX, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM
	page.drawText(`TIN: ${f(data.applicantTin, "__________________")}`, { x: sigX, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM
	page.drawText(`CTC No.: ${f(data.applicantCtcNo, "______________")}`, { x: sigX, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM
	page.drawText(`Place: ${f(data.applicantPlace, "________________")}`, { x: sigX, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM
	page.drawText(`Date: ${f(data.applicantDate, "_________________")}`, { x: sigX, y, size: SIZE_SM, font: regular, color: INK })

	y -= LH * 1.8

	page.drawText("REPUBLIC OF THE PHILIPPINES)", { x, y, size: SIZE_BODY, font: regular, color: INK })
	y -= LH_SM
	page.drawText(`${f(data.subscribedPlace, "____________________________")}) S.S.`, { x, y, size: SIZE_BODY, font: regular, color: INK })
	y -= LH * 1.4

	const subscribed = `SUBSCRIBED AND SWORN TO BEFORE ME, this day of ${f(data.subscribedDay, "____________")} in ${f(data.subscribedPlace, "________________")}, affiant exhibiting to me his/her Community Tax Certificate No. issued on ${f(data.ctcIssuedOn, "________________")} 20${f(data.ctcIssuedYear, "____")} at ${f(data.ctcIssuedAt, "__________________________")}.`
	y = drawParagraph(page, subscribed, x, y, regular, SIZE_BODY, CONTENT_W, LH)

	await downloadPdf(pdf, `affidavit-of-undertaking-${Date.now()}.pdf`)
}

// ── Affidavit of Undertaking with Minor ───────────────────────────────────────
export async function exportAffidavitOfUndertakingWithMinor(
	data: AffidavitOfUndertakingWithMinorData
): Promise<void> {
	const pdf = await PDFDocument.create()
	const regular = await pdf.embedFont(StandardFonts.TimesRoman)
	const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)

	let page = pdf.addPage([PAGE_W, PAGE_H])
	const LH = SIZE_BODY * 1.55
	const LH_SM = SIZE_SM * 1.5
	let y = PAGE_H - MARGIN_TOP
	const x = MARGIN_H
	const indentX = x + 28

	// Header
	y = drawCentred(page, "Republic of the Philippines", y, bold, SIZE_TITLE)
	y -= LH * 0.8

	// Introduction
	const allSameStatus = data.companionLines.every(
		line => f(line.civilStatus) === f(data.companionLines[0]?.civilStatus || "")
	)

	let companionText = ""
	if (allSameStatus && data.companionLines.length > 0) {
		// All have same status: "Name1 and Name2, single"
		const names = data.companionLines.map(line => f(line.name)).join(" and ")
		const status = f(data.companionLines[0]?.civilStatus || "")
		companionText = `${names}, ${status}`
	} else {
		// Different statuses: "Name1, single and Name2, married"
		companionText = data.companionLines
			.map(line => `${f(line.name)}, ${f(line.civilStatus)}`)
			.join(" and ")
	}

	const intro = `I/We ${companionText} of legal age, ${f(data.companionLegalAge)}, and residing at ${f(data.companionAddress)}, after having been sworn to in accordance with the law do hereby depose and state that:`
	y = drawParagraph(page, intro, x, y, regular, SIZE_BODY, CONTENT_W, LH)
	y -= LH * 0.5

	const ensureSpace = (needed: number) => {
		if (y < MARGIN_BOTTOM + needed) {
			page = pdf.addPage([PAGE_W, PAGE_H])
			y = PAGE_H - MARGIN_TOP
		}
	}

	// Item 1
	page.drawText("1.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item1 = `That I/am/we are the companion of minor ${f(data.minorFirstName)} ${f(data.minorLastName)} who together with me/us will travel to ${f(data.travelCountry)} (date of travel) for the purpose of ${f(data.travelPurpose)} on ${f(data.travelDateStart)}.`
	y = drawParagraph(page, item1, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.5

	// Item 2
	ensureSpace(100)
	page.drawText("2.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item2 = `That said minor is the child of ${f(data.minorParentFirstName)} ${f(data.minorParentLastName)} who gave their full consent and permission to me as companion of their daughter/son.`
	y = drawParagraph(page, item2, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.5

	// Item 3
	page.drawText("3.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item3 = `That I am/We are the ${f(data.minorRelationship)} of the said minor;`
	y = drawParagraph(page, item3, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.5

	// Item 4
	ensureSpace(120)
	page.drawText("4.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item4 = `That I/We hereby undertake and affirm that I/We together with the minor will return to the Philippines as soon as we finish the duration of our ${f(data.returnDate)} in ${f(data.returnCountry)}.`
	y = drawParagraph(page, item4, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.5

	// Item 5
	page.drawText("5.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item5 = "That I/We assume full responsibility over the minor's safety and welfare during the entire duration of our travel and stay at (place where minor(s) is to stay) and hold the staff, officers and/or any employee of DSWB Field Office MIMAROPA free and harmless from all and any liability arising from the processing of this application."
	y = drawParagraph(page, item5, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH * 0.5

	// Item 6
	ensureSpace(100)
	page.drawText("6.", { x: indentX, y, size: SIZE_BODY, font: regular, color: INK })
	const item6 =
		"That this affidavit was executed for the purpose of attesting to the truth of the foregoing facts and for whatever legal purpose it may serve."
	y = drawParagraph(page, item6, indentX + 16, y, regular, SIZE_BODY, CONTENT_W - 44, LH)
	y -= LH

	ensureSpace(240)

	// IN WITNESS WHEREOF
	const witness = `IN WITNESS WHEREOF, I have hereunto set my hand this ${f(data.signatureDay, "___")} th day of ${f(data.signatureMonth, "_______")}, 20${f(data.signatureYear, "__")} in ${f(data.signatureLocation, "_____________")}, Philippines.`
	y = drawParagraph(page, witness, x, y, regular, SIZE_BODY, CONTENT_W, LH)
	y -= LH * 1.2

	// Signature line
	const sigX = x + 200
	page.drawLine({ start: { x: sigX, y }, end: { x: sigX + 200, y }, thickness: 0.8, color: INK })
	y -= LH_SM
	page.drawText("AFFIANT", { x: sigX + 60, y, size: SIZE_SM, font: regular, color: INK })

	y -= LH * 1.8

	// SUBSCRIBED AND SWORN
	const subscribed = `SUBSCRIBE AND SWORN TO before me this___ in day of____, 20____ in ${f(data.subscribedLocation, "Philippines")}. Affiant exhibited to me his/her ${f(data.governmentIdType, "ID")} No. ${f(data.governmentIdNumber, "_____")}, issued on ${f(data.governmentIdDate, "_____")} thereon as proof of her identity.`
	y = drawParagraph(page, subscribed, x, y, regular, SIZE_BODY, CONTENT_W, LH)

	y -= LH * 2.2

	// NOTARY PUBLIC section
	y = drawCentred(page, "NOTARY PUBLIC", y, regular, SIZE_SM)
	y -= LH

	page.drawText(`Doc. No. _______`, { x, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM
	page.drawText(`Page No. ______`, { x, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM
	page.drawText(`Book No. ______`, { x, y, size: SIZE_SM, font: regular, color: INK })
	y -= LH_SM
	page.drawText(`Series of ______`, { x, y, size: SIZE_SM, font: regular, color: INK })

	await downloadPdf(pdf, `affidavit-of-undertaking-with-minor-${Date.now()}.pdf`)
}

// ── Sworn Statement of Assets, Liabilities and Net Worth ────────────────────
export async function exportSwornStatementAssetsLiabilitiesNetWorth(
	data: SwornStatementAssetsLiabilitiesNetWorthData
): Promise<void> {
	const pdf = await PDFDocument.create()
	const regular = await pdf.embedFont(StandardFonts.TimesRoman)
	const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)
	const italic = await pdf.embedFont(StandardFonts.TimesRomanItalic)

	let page = pdf.addPage([PAGE_W, PAGE_H])
	const LH = SIZE_BODY * 1.35
	const LH_SM = SIZE_SM * 1.3
	const x = MARGIN_H
	const indentX = x + 18
	let y = PAGE_H - 28

	const ensureSpace = (needed: number) => {
		if (y < MARGIN_BOTTOM + needed) {
			page = pdf.addPage([PAGE_W, PAGE_H])
			y = PAGE_H - 28
		}
	}

	const drawHeader = () => {
		page.drawText("Revised as of January 2015", { x: PAGE_W - 170, y, size: 8, font: regular, color: INK })
		y -= 10
		page.drawText("Per CSC Resolution No. 1500888", { x: PAGE_W - 170, y, size: 8, font: regular, color: INK })
		y -= 10
		page.drawText("Promulgated on January 23, 2015", { x: PAGE_W - 170, y, size: 8, font: regular, color: INK })
		y -= 20
		page.drawText("SWORN STATEMENT OF ASSETS, LIABILITIES AND NET WORTH", { x: 86, y, size: 12, font: bold, color: INK })
		y -= 14
		page.drawText(`As of ${f(data.asOfDate)}`, { x: 220, y, size: 10, font: regular, color: INK })
		y -= 12
		page.drawText("(Required by R.A. 6713)", { x: 236, y, size: 8, font: italic, color: INK })
		y -= 18
	}

	drawHeader()

	page.drawText("[ ] Joint Filing   [ ] Separate Filing   [ ] Not Applicable", { x: 180, y, size: 8, font: regular, color: INK })
	y -= 18

	page.drawText("DECLARANT:", { x, y, size: 8, font: bold, color: INK })
	page.drawText("POSITION:", { x: 360, y, size: 8, font: bold, color: INK })
	y -= 10
	page.drawLine({ start: { x: x + 72, y }, end: { x: x + 280, y }, thickness: 0.6, color: INK })
	page.drawLine({ start: { x: 420, y }, end: { x: 560, y }, thickness: 0.6, color: INK })
	y -= 10
	page.drawText(`ADDRESS: ${f(data.declarantOfficeAddress)}`, { x, y, size: 8, font: regular, color: INK })
	page.drawLine({ start: { x: 70, y }, end: { x: 280, y }, thickness: 0.6, color: INK })
	y -= 12
	page.drawText(`AGENCY/OFFICE: ${f(data.declarantAgencyOffice)}`, { x: 360, y, size: 8, font: regular, color: INK })
	y -= 10
	page.drawLine({ start: { x: 420, y }, end: { x: 560, y }, thickness: 0.6, color: INK })
	y -= 10
	page.drawText("OFFICE ADDRESS:", { x: 360, y, size: 8, font: regular, color: INK })
	page.drawLine({ start: { x: 420, y }, end: { x: 560, y }, thickness: 0.6, color: INK })
	y -= 18

	page.drawText("SPOUSE:", { x, y, size: 8, font: bold, color: INK })
	page.drawText("POSITION:", { x: 360, y, size: 8, font: bold, color: INK })
	y -= 10
	page.drawLine({ start: { x: x + 72, y }, end: { x: x + 280, y }, thickness: 0.6, color: INK })
	page.drawLine({ start: { x: 420, y }, end: { x: 560, y }, thickness: 0.6, color: INK })
	y -= 10
	page.drawText(`ADDRESS: ${f(data.spouseOfficeAddress)}`, { x, y, size: 8, font: regular, color: INK })
	page.drawLine({ start: { x: 70, y }, end: { x: 280, y }, thickness: 0.6, color: INK })
	y -= 12
	page.drawText(`AGENCY/OFFICE: ${f(data.spouseAgencyOffice)}`, { x: 360, y, size: 8, font: regular, color: INK })
	page.drawLine({ start: { x: 420, y }, end: { x: 560, y }, thickness: 0.6, color: INK })
	y -= 10
	page.drawText("OFFICE ADDRESS:", { x: 360, y, size: 8, font: regular, color: INK })
	page.drawLine({ start: { x: 420, y }, end: { x: 560, y }, thickness: 0.6, color: INK })
	y -= 18

	const drawTable = (headers: string[], widths: number[], rows: Array<string[]>, rowHeight = 18) => {
		const tableX = x
		const tableWidth = widths.reduce((sum, width) => sum + width, 0)
		page.drawRectangle({ x: tableX, y: y - rowHeight, width: tableWidth, height: rowHeight, borderColor: INK, borderWidth: 0.7, color: rgb(0.82, 0.82, 0.82) })
		let currentX = tableX
		for (const [index, header] of headers.entries()) {
			if (index > 0) page.drawLine({ start: { x: currentX, y }, end: { x: currentX, y: y - rowHeight }, thickness: 0.7, color: INK })
			page.drawText(header, { x: currentX + 3, y: y - 12, size: 7, font: bold, color: INK })
			currentX += widths[index]!
		}
		y -= rowHeight
		for (const row of rows) {
			if (y < MARGIN_BOTTOM + rowHeight + 12) {
				page = pdf.addPage([PAGE_W, PAGE_H])
				y = PAGE_H - 28
				drawHeader()
			}
			page.drawRectangle({ x: tableX, y: y - rowHeight, width: tableWidth, height: rowHeight, borderColor: INK, borderWidth: 0.6 })
			currentX = tableX
			for (const [index, cell] of row.entries()) {
				if (index > 0) page.drawLine({ start: { x: currentX, y }, end: { x: currentX, y: y - rowHeight }, thickness: 0.6, color: INK })
				if (cell.trim()) page.drawText(cell, { x: currentX + 3, y: y - 12, size: 7, font: regular, color: INK })
				currentX += widths[index]!
			}
			y -= rowHeight
		}
	}

	page.drawText("UNMARRIED CHILDREN BELOW EIGHTEEN (18) YEARS OF AGE LIVING IN DECLARANT'S HOUSEHOLD", { x: 90, y, size: 9, font: bold, color: INK })
	y -= 14
	drawTable(
		["NAME", "DATE OF BIRTH", "AGE"],
		[220, 150, 100],
		(data.householdChildren.length > 0 ? data.householdChildren : defaultSwornStatementAssetsLiabilitiesNetWorth.householdChildren).map(row => [row.name, row.dateOfBirth, row.age]),
		18
	)
	y -= 8

	page.drawText("1. ASSETS", { x, y, size: 9, font: bold, color: INK })
	y -= 10
	page.drawText("a. Real Properties*", { x, y, size: 9, font: bold, color: INK })
	y -= 10
	drawTable(
		["Description", "Kind", "Exact Location", "Assessed Value", "Current Fair Market Value", "Year", "Mode", "Acquisition Cost"],
		[90, 70, 110, 70, 90, 40, 40, 60],
		(data.realProperties.length > 0 ? data.realProperties : defaultSwornStatementAssetsLiabilitiesNetWorth.realProperties).map(row => [
			row.description,
			row.kind,
			row.exactLocation,
			row.assessedValue,
			row.currentFairMarketValue,
			row.acquisitionYear,
			row.acquisitionMode,
			row.acquisitionCost,
		]),
		18
	)
	page.drawText(`Subtotal: ${f(data.totalAssets)}`, { x: PAGE_W - 180, y: y - 10, size: 8, font: bold, color: INK })
	y -= 24
	page.drawText("b. Personal Properties*", { x, y, size: 9, font: bold, color: INK })
	y -= 10
	drawTable(
		["Description", "Year Acquired", "Acquisition Cost/Amount"],
		[300, 160, 140],
		(data.personalProperties.length > 0 ? data.personalProperties : defaultSwornStatementAssetsLiabilitiesNetWorth.personalProperties).map(row => [row.description, row.yearAcquired, row.acquisitionCostAmount]),
		18
	)
	page.drawText(`Subtotal: ${f(data.totalAssets)}`, { x: PAGE_W - 180, y: y - 10, size: 8, font: bold, color: INK })
	y -= 20
	page.drawText(`TOTAL ASSETS (a+b): ${f(data.totalAssets)}`, { x: 300, y: y - 8, size: 9, font: bold, color: INK })
	y -= 20

	page.drawText("2. LIABILITIES*", { x, y, size: 9, font: bold, color: INK })
	y -= 10
	drawTable(
		["Nature", "Name of Creditors", "Outstanding Balance"],
		[180, 180, 200],
		(data.liabilities.length > 0 ? data.liabilities : defaultSwornStatementAssetsLiabilitiesNetWorth.liabilities).map(row => [row.nature, row.creditor, row.outstandingBalance]),
		18
	)
	page.drawText(`TOTAL LIABILITIES: ${f(data.totalLiabilities)}`, { x: 250, y: y - 8, size: 9, font: bold, color: INK })
	y -= 20
	page.drawText(`NET WORTH: Total Assets less Total Liabilities = ${f(data.netWorth)}`, { x: 160, y: y - 8, size: 9, font: bold, color: INK })
	y -= 18

	page.drawText("BUSINESS INTERESTS AND FINANCIAL CONNECTIONS", { x: 130, y, size: 9, font: bold, color: INK })
	y -= 10
	drawTable(
		["Name of Entity/Business Enterprise", "Business Address", "Nature of Business Interest &/or Financial Connection", "Date of Acquisition"],
		[120, 110, 170, 100],
		(data.businessInterests.length > 0 ? data.businessInterests : defaultSwornStatementAssetsLiabilitiesNetWorth.businessInterests).map(row => [row.nameOfEntity, row.businessAddress, row.natureOfBusinessInterest, row.dateOfAcquisition]),
		18
	)
	y -= 18

	page.drawText("RELATIVES IN THE GOVERNMENT SERVICE", { x: 150, y, size: 9, font: bold, color: INK })
	y -= 10
	drawTable(
		["Name of Relative", "Relationship", "Position", "Name of Agency/Office and Address"],
		[120, 90, 90, 210],
		(data.relativesInGovernmentService.length > 0 ? data.relativesInGovernmentService : defaultSwornStatementAssetsLiabilitiesNetWorth.relativesInGovernmentService).map(row => [row.name, row.relationship, row.position, row.agencyOfficeAddress]),
		18
	)
	y -= 10

	page.drawText(
		"I hereby certify that these are true and correct statements of my assets, liabilities, net worth, business interests and financial connections, including those of my spouse and unmarried children below eighteen (18) years of age living in my household, and that to the best of my knowledge, the above-enumerated are names of my relatives in the government within the fourth civil degree of consanguinity or affinity.",
		{ x, y, size: 8, font: regular, color: INK, maxWidth: CONTENT_W }
	)
	y -= 36
	page.drawText(
		"I hereby authorize the Ombudsman or his/her duly authorized representative to obtain and secure from all appropriate government agencies, including the Bureau of Internal Revenue such documents that may show my assets, liabilities, net worth, business interests and financial connections, to include those of my spouse and unmarried children below 18 years of age living with me in my household covering previous years to include the year I first assumed office in government.",
		{ x, y, size: 8, font: regular, color: INK, maxWidth: CONTENT_W }
	)
	y -= 34

	page.drawText(`Date: ${f(data.statementDate, "____________________")}`, { x, y, size: 8, font: regular, color: INK })
	y -= 22

	const sigW = 230
	page.drawLine({ start: { x, y }, end: { x: x + sigW, y }, thickness: 0.6, color: INK })
	page.drawLine({ start: { x: PAGE_W - MARGIN_H - sigW, y }, end: { x: PAGE_W - MARGIN_H, y }, thickness: 0.6, color: INK })
	y -= 10
	page.drawText("(Signature of Declarant)", { x: 48, y, size: 8, font: italic, color: INK })
	page.drawText("(Signature of Co-Declarant/Spouse)", { x: PAGE_W - 210, y, size: 8, font: italic, color: INK })
	y -= 12

	page.drawText("Government Issued", { x, y, size: 8, font: regular, color: INK })
	page.drawText("Government Issued", { x: PAGE_W - 230, y, size: 8, font: regular, color: INK })
	y -= 10
	page.drawText(`ID: ${f(data.declarantGovIdType)}`, { x, y, size: 8, font: regular, color: INK })
	page.drawText(`ID: ${f(data.spouseGovIdType)}`, { x: PAGE_W - 230, y, size: 8, font: regular, color: INK })
	y -= 10
	page.drawText(`ID No.: ${f(data.declarantGovIdNo)}`, { x, y, size: 8, font: regular, color: INK })
	page.drawText(`ID No.: ${f(data.spouseGovIdNo)}`, { x: PAGE_W - 230, y, size: 8, font: regular, color: INK })
	y -= 10
	page.drawText(`Date Issued: ${f(data.declarantGovIdDateIssued)}`, { x, y, size: 8, font: regular, color: INK })
	page.drawText(`Date Issued: ${f(data.spouseGovIdDateIssued)}`, { x: PAGE_W - 230, y, size: 8, font: regular, color: INK })
	y -= 20

	page.drawText("SUBSCRIBED AND SWORN", { x, y, size: 9, font: bold, color: INK })
	page.drawText(`to before me this ${f(data.subscribedDay, "__")} day of ${f(data.subscribedMonth, "__")}, ${f(data.subscribedYear, "____")}`, { x: 146, y, size: 8, font: regular, color: INK })
	y -= 10
	page.drawText(`at ${f(data.subscribedLocation, "________________")}, affiant exhibiting to me the above-stated government issued identification card.`, { x, y, size: 8, font: regular, color: INK })
	y -= 24
	page.drawLine({ start: { x: x + 20, y }, end: { x: x + 230, y }, thickness: 0.6, color: INK })
	page.drawText("(Person Administering Oath)", { x: 360, y, size: 8, font: italic, color: INK })

	await downloadPdf(pdf, `sworn-statement-assets-liabilities-net-worth-${Date.now()}.pdf`)
}

// ── Affidavit of Desistance ──────────────────────────────────────────────────
export async function exportAffidavitOfDesistance(
	data: AffidavitOfDesistanceData
): Promise<void> {
	const pdf = await PDFDocument.create()
	const regular = await pdf.embedFont(StandardFonts.TimesRoman)
	const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)
	const italic = await pdf.embedFont(StandardFonts.TimesRomanItalic)

	let page = pdf.addPage([PAGE_W, PAGE_H])
	const LH = SIZE_BODY * 1.6
	const LH_SM = SIZE_SM * 1.4
	const x = MARGIN_H
	const indentX = x + 24
	let y = PAGE_H - MARGIN_TOP

	const ensureSpace = (needed: number) => {
		if (y < MARGIN_BOTTOM + needed) {
			page = pdf.addPage([PAGE_W, PAGE_H])
			y = PAGE_H - MARGIN_TOP
		}
	}

	const drawParagraphWithPageBreak = (
		text: string,
		xPos: number,
		size: number,
		maxWidth: number,
		font: PDFFont = regular,
		lineHeight = LH
	) => {
		const lines = wrapText(text, font, size, maxWidth)
		for (const line of lines) {
			if (y < MARGIN_BOTTOM + lineHeight) {
				page = pdf.addPage([PAGE_W, PAGE_H])
				y = PAGE_H - MARGIN_TOP
			}
			page.drawText(line, { x: xPos, y, size, font, color: INK })
			y -= lineHeight
		}
	}

	page.drawText("REPUBLIC OF THE PHILIPPINES", { x, y, size: SIZE_BODY, font: regular, color: INK })
	y -= LH_SM
	page.drawText(`CITY/MUNICIPALITY OF ${f(data.cityMunicipality)} ) S.S.`, { x, y, size: SIZE_BODY, font: regular, color: INK })
	y -= LH * 1.8

	y = drawCentred(page, "AFFIDAVIT OF DESISTANCE", y, bold, SIZE_TITLE + 2)
	y -= LH * 0.4

	const opening = `I, ${f(data.affiantName)}, of legal age, ${f(data.citizenship, "Filipino")} and a resident of ${f(data.address)}, after having duly sworn to in accordance with law hereby depose and state:`
	drawParagraphWithPageBreak(opening, x, SIZE_BODY + 1, CONTENT_W)
	y -= LH * 0.4

	const items = [
		`That I am the complaining witness for violation of ${f(data.lawViolation)} and ${f(data.offense)} against ${f(data.respondentName)} in the case entitled "${f(data.caseTitle)}", with Criminal Case No. ${f(data.criminalCaseNo)}, pending before Regional Trial Court, Branch No. ${f(data.courtBranchNo)}, ${f(data.courtLocation)}.`,
		f(data.desistanceReason),
		"That I was never forced nor intimidated in order to execute this Affidavit of Desistance;",
		f(data.withdrawalStatement),
		f(data.dismissalRequest),
	]

	for (const [index, item] of items.entries()) {
		ensureSpace(100)
		page.drawText(`${index + 1}.`, { x: indentX, y, size: SIZE_BODY + 1, font: regular, color: INK })
		drawParagraphWithPageBreak(item, indentX + 18, SIZE_BODY + 1, CONTENT_W - 40)
		y -= LH * 0.35
	}

	y -= LH * 0.8
	ensureSpace(80)
	page.drawText("Further affiant sayeth naught.", { x: x + 8, y, size: SIZE_BODY + 2, font: italic, color: INK })
	y -= LH * 1.6

	const witnessText = `IN WITNESS WHEREOF, I hereby set my hand, this ${f(data.witnessDay, "__")} day of ${f(data.witnessMonthYear)} at the City/Municipality of ${f(data.witnessCityMunicipality)}.`
	drawParagraphWithPageBreak(witnessText, x, SIZE_BODY + 1, CONTENT_W)
	y -= LH * 2.2

	ensureSpace(90)
	const affiantName = f(data.affiantName)
	const nameW = bold.widthOfTextAtSize(affiantName, SIZE_TITLE + 1)
	const nameX = (PAGE_W - nameW) / 2
	page.drawText(affiantName, { x: nameX, y, size: SIZE_TITLE + 1, font: bold, color: INK })
	y -= LH * 1.1
	const role = f(data.affiantRole, "Complaining Witness")
	const roleW = regular.widthOfTextAtSize(role, SIZE_TITLE)
	page.drawText(role, { x: (PAGE_W - roleW) / 2, y, size: SIZE_TITLE, font: regular, color: INK })
	y -= LH * 1.8

	const subscribed = `SUBSCRIBED AND SWORN to before me this, this ${f(data.subscribedDay, "__")} day of ${f(data.subscribedMonthYear)}, at the City/Municipality of ${f(data.subscribedCityMunicipality)}. Affiant executing to me his ${f(data.idType)} bearing number ${f(data.idNumber)} as proof of his identity.`
	drawParagraphWithPageBreak(subscribed, x, SIZE_BODY + 1, CONTENT_W)

	await downloadPdf(pdf, `affidavit-of-desistance-${Date.now()}.pdf`)
}

// ── Download helper ───────────────────────────────────────────────────────────
async function downloadPdf(pdf: PDFDocument, filename: string): Promise<void> {
	const bytes = await pdf.save()
	const blob = new Blob([Uint8Array.from(bytes)], { type: "application/pdf" })
	const url = URL.createObjectURL(blob)
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.download = filename
	anchor.click()
	URL.revokeObjectURL(url)
}
