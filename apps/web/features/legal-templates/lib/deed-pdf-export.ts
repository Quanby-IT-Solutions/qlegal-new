import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib"

import type {
	DeedOfAbsoluteSaleData,
	DeedOfAbsoluteSaleMotorVehicleData,
	DeedParty,
} from "../types"
import { pesoAmountLabel } from "./amount-in-words"
import {
	absoluteSaleTerms,
	consentingSpouses,
	marginColumns,
	marginSigners,
	salePartiesClause,
} from "./deed-of-absolute-sale-wording"
import { motorVehicleDeedTerms, partySeparator } from "./motor-vehicle-deed-wording"
import { executionVenue, notarialVenue } from "./notarial-venue"
import { downloadPdf, sanitizePdfText, wrapText } from "./pdf-export"

const PAGE_W = 612
const PAGE_H = 792
const MARGIN_H = 72
const TOP_Y = PAGE_H - 72
const BOTTOM_Y = 60
const CONTENT_W = PAGE_W - MARGIN_H * 2
const INK = rgb(0, 0, 0)
const SIZE_SM = 9
const SIZE_BODY = 10
const SIZE_TITLE = 12
const LH = SIZE_BODY * 1.45
const INDENT = 36
const SIGNATURE_ROW_H = 64

const f = (value: string, fallback = "_____________") => (value.trim() ? value : fallback)

type Signer = { name: string; role: string }
type SignatureGroup = { heading?: { text: string; align: "centre" | "left" }; signers: Signer[] }

const SECTION_HEADING_H = LH * 2.6

/**
 * Flowing page layout for deeds: every helper advances a shared cursor and starts a new page
 * when the next unit would not fit, so a deed grows to as many pages as its parties need.
 */
async function createDeedLayout() {
	const pdf = await PDFDocument.create()
	const regular = await pdf.embedFont(StandardFonts.TimesRoman)
	const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)
	let page = pdf.addPage([PAGE_W, PAGE_H])
	let y = TOP_Y

	/** Starts a new page when fewer than `needed` points remain above the bottom margin. */
	const ensureSpace = (needed: number) => {
		if (y - needed < BOTTOM_Y) {
			page = pdf.addPage([PAGE_W, PAGE_H])
			y = TOP_Y
		}
	}

	const lines = (text: string, size: number, width: number, firstIndent: number) => {
		const result: Array<{ text: string; indent: number }> = []
		let line = ""
		for (const word of sanitizePdfText(text).split(" ")) {
			const test = line ? `${line} ${word}` : word
			const indent = result.length === 0 ? firstIndent : 0
			if (line && regular.widthOfTextAtSize(test, size) > width - indent) {
				result.push({ text: line, indent })
				line = word
			} else {
				line = test
			}
		}
		if (line) result.push({ text: line, indent: result.length === 0 ? firstIndent : 0 })
		return result
	}

	const centred = (text: string, size = SIZE_BODY) => {
		ensureSpace(size * 1.6)
		page.drawText(text, {
			x: (PAGE_W - bold.widthOfTextAtSize(text, size)) / 2,
			y,
			size,
			font: bold,
			color: INK,
		})
		y -= size * 1.6
	}

	/**
	 * Body paragraph, broken between lines across pages. `keepWithNext` is the height of what
	 * must follow on the same page; the whole paragraph moves to a new page to stay with it.
	 */
	const paragraph = (
		text: string,
		{ indent = INDENT, keepWithNext = 0, left = 0, size = SIZE_BODY, lineHeight = LH } = {}
	) => {
		const wrapped = lines(text, size, CONTENT_W - left * 2, indent)
		if (keepWithNext > 0) ensureSpace(wrapped.length * lineHeight + keepWithNext)
		for (const line of wrapped) {
			ensureSpace(lineHeight)
			page.drawText(line.text, {
				x: MARGIN_H + left + line.indent,
				y,
				size,
				font: regular,
				color: INK,
			})
			y -= lineHeight
		}
		y -= LH * 0.4
	}

	const label = (text: string, { keepWithNext = 0 } = {}) => {
		ensureSpace(LH + keepWithNext)
		page.drawText(text, { x: MARGIN_H, y, size: SIZE_BODY, font: bold, color: INK })
		y -= LH * 1.4
	}

	const signature = (signer: Signer, centreX: number) => {
		const lineW = 190
		page.drawLine({
			start: { x: centreX - lineW / 2, y },
			end: { x: centreX + lineW / 2, y },
			thickness: 0.75,
			color: INK,
		})
		const name = f(signer.name, "____________________").toUpperCase()
		page.drawText(name, {
			x: centreX - bold.widthOfTextAtSize(name, SIZE_SM) / 2,
			y: y - 11,
			size: SIZE_SM,
			font: bold,
			color: INK,
		})
		page.drawText(signer.role, {
			x: centreX - regular.widthOfTextAtSize(signer.role, SIZE_SM) / 2,
			y: y - 22,
			size: SIZE_SM,
			font: regular,
			color: INK,
		})
	}

	/** Signatures two per row; a row (line, name and role) is never split across pages. */
	const signatureRows = (signers: Signer[]) => {
		const leftCentre = MARGIN_H + CONTENT_W / 4
		const rightCentre = MARGIN_H + (CONTENT_W * 3) / 4
		for (let i = 0; i < signers.length; i += 2) {
			ensureSpace(SIGNATURE_ROW_H)
			y -= 30
			signature(signers[i]!, leftCentre)
			const right = signers[i + 1]
			if (right) signature(right, rightCentre)
			y -= 30
		}
	}

	const groupHeight = (group: SignatureGroup) =>
		group.signers.length === 0
			? 0
			: (group.heading ? SECTION_HEADING_H : 0) +
				Math.ceil(group.signers.length / 2) * SIGNATURE_ROW_H

	/**
	 * The "IN WITNESS WHEREOF" clause and every signature group after it. The clause moves to a
	 * new page together with all the signatures when they fit on one page, so signatures are never
	 * stranded on a page without deed text. With too many signers to fit, it keeps at least the
	 * first row, and later rows and groups (each heading with its first row) continue overleaf.
	 */
	const closingWithSignatures = (closing: string, groups: SignatureGroup[]) => {
		const closingH = lines(closing, SIZE_BODY, CONTENT_W, INDENT).length * LH + LH * 0.4
		const signaturesH = groups.reduce((sum, group) => sum + groupHeight(group), 0)
		const fitsOnOnePage = closingH + signaturesH <= TOP_Y - BOTTOM_Y
		paragraph(closing, { keepWithNext: fitsOnOnePage ? signaturesH : SIGNATURE_ROW_H })
		for (const group of groups) {
			if (group.signers.length === 0) continue
			if (group.heading) {
				ensureSpace(SECTION_HEADING_H + SIGNATURE_ROW_H)
				y -= LH
				if (group.heading.align === "centre") centred(group.heading.text, SIZE_SM)
				else label(group.heading.text)
			}
			signatureRows(group.signers)
		}
	}

	/** A table kept whole on one page. */
	const table = (rows: string[][], widths: number[], rowH = 15) => {
		const left = (PAGE_W - widths.reduce((sum, width) => sum + width, 0)) / 2
		ensureSpace(rows.length * rowH)
		for (const row of rows) {
			let cellX = left
			row.forEach((cell, index) => {
				const width = widths[index]!
				page.drawRectangle({
					x: cellX,
					y: y - rowH + 4,
					width,
					height: rowH,
					borderColor: INK,
					borderWidth: 0.5,
				})
				const text = wrapText(cell, regular, SIZE_SM, width - 6)[0] ?? ""
				page.drawText(text, { x: cellX + 3, y: y - 7, size: SIZE_SM, font: regular, color: INK })
				cellX += width
			})
			y -= rowH
		}
		y -= LH * 1.2
	}

	/**
	 * Signature lines running up the left margin of every page but the last, which carries the
	 * full signature blocks — each party signs every page of an instrument affecting land.
	 * The first signer sits at the bottom; slots shrink to fit when there are many signers.
	 */
	const marginSignatures = (roles: string[]) => {
		if (roles.length === 0) return
		const pages = pdf.getPages().slice(0, -1)
		const columns = marginColumns(roles)
		const slotH = Math.min(130, (TOP_Y - BOTTOM_Y) / columns[0]!.length)
		const size = 7
		// One column sits near the text; several spread across the margin, first at the page edge.
		const columnLineX = (column: number) =>
			columns.length === 1 ? 44 : 18 + (column * 40) / (columns.length - 1)
		for (const marginPage of pages) {
			columns.forEach((columnRoles, column) =>
				columnRoles.forEach((role, index) => {
					const lineX = columnLineX(column)
					const slotY = BOTTOM_Y + index * slotH
					marginPage.drawLine({
						start: { x: lineX, y: slotY + 6 },
						end: { x: lineX, y: slotY + slotH - 6 },
						thickness: 0.6,
						color: INK,
					})
					const width = regular.widthOfTextAtSize(role, size)
					marginPage.drawText(role, {
						x: lineX + 9,
						y: slotY + (slotH - width) / 2,
						size,
						font: regular,
						color: INK,
						rotate: degrees(90),
					})
				})
			)
		}
	}

	return {
		centred,
		paragraph,
		label,
		table,
		closingWithSignatures,
		gap: (points: number) => {
			y -= points
		},
		marginSignatures,
		save: (filename: string) => downloadPdf(pdf, filename),
	}
}

// ── Deed of Absolute Sale (real property) ─────────────────────────────────────
export async function exportDeedOfAbsoluteSale(
	data: DeedOfAbsoluteSaleData,
	{ marginSignatures = false }: { marginSignatures?: boolean } = {}
): Promise<void> {
	const doc = await createDeedLayout()
	const terms = absoluteSaleTerms(data)
	const area = data.areaInFigures.trim()
	const areaPhrase = data.areaInWords.trim()
		? `${data.areaInWords.trim().toUpperCase()} (${f(area)})`
		: f(area)

	doc.centred("DEED OF ABSOLUTE SALE", SIZE_TITLE)
	doc.gap(LH * 0.4)
	doc.label("KNOW ALL MEN BY THESE PRESENTS:")
	doc.paragraph(
		`This DEED OF ABSOLUTE SALE is made and executed ${executionVenue(data.notarizationType, data.executionPlace)}, by and between:`
	)
	doc.paragraph(`${salePartiesClause(data.sellers)}, ${terms.sellerReferredTo} "${terms.seller}";`)
	doc.centred("- and -")
	doc.paragraph(`${salePartiesClause(data.buyers)}, ${terms.buyerReferredTo} "${terms.buyer}".`)
	doc.centred("WITNESSETH:")
	doc.paragraph(
		`WHEREAS, ${terms.registeredOwner} of a certain parcel of land situated in ${f(data.propertyLocation)}, covered by Transfer Certificate of Title (TCT) No. ${f(data.tctNo)}, issued by the Registry of Deeds of ${f(data.registryOfDeeds)}, containing an area of ${areaPhrase} square meters, more or less, and more particularly described as follows:`
	)
	doc.paragraph(`"${f(data.technicalDescription, "Technical description of the property")}"`, {
		indent: 0,
		left: 24,
		size: SIZE_SM,
		lineHeight: SIZE_SM * 1.45,
	})
	doc.paragraph(terms.offer)
	doc.paragraph(
		`NOW, THEREFORE, for and in consideration of the sum of ${f(data.priceInWords)} (${f(pesoAmountLabel(data.priceInFigures), "PHP ________")}), Philippine Currency, receipt of which is hereby acknowledged by the ${terms.seller} to ${terms.sellerPronoun} entire satisfaction, the ${terms.seller} ${terms.conveys} SELL, TRANSFER AND CONVEY, IN A MANNER ABSOLUTE AND IRREVOCABLE, unto the ${terms.buyer}, ${terms.buyerPronoun} heirs, successors and assigns, the above-described parcel of land, together with all the improvements existing thereon;`
	)
	doc.paragraph(terms.warranty)
	doc.paragraph(terms.acceptance)
	doc.closingWithSignatures(
		`IN WITNESS WHEREOF, the parties have hereunto set their hands this ${f(data.executionDate)}, at ${notarialVenue(data.notarizationType, data.executionPlace)}.`,
		[
			{
				signers: [
					...data.sellers.map(party => ({ name: party.name, role: "Seller" })),
					...data.buyers.map(party => ({ name: party.name, role: "Buyer" })),
				],
			},
			{
				heading: { text: terms.consentHeading, align: "left" },
				signers: consentingSpouses(data).map(({ party }) => ({
					name: party.spouseName,
					role: "Seller's Spouse",
				})),
			},
			{
				heading: { text: "SIGNED IN THE PRESENCE OF:", align: "centre" },
				signers: data.witnesses.map(name => ({ name, role: "Witness" })),
			},
		]
	)

	if (marginSignatures) doc.marginSignatures(marginSigners(data).map(signer => signer.role))

	await doc.save(
		`deed-of-absolute-sale${marginSignatures ? "-contract-affecting-land" : ""}-${Date.now()}.pdf`
	)
}

// ── Deed of Absolute Sale of Motor Vehicle ────────────────────────────────────
export async function exportDeedOfAbsoluteSaleMotorVehicle(
	data: DeedOfAbsoluteSaleMotorVehicleData
): Promise<void> {
	const doc = await createDeedLayout()
	const terms = motorVehicleDeedTerms(data)
	const partyClauses = (parties: DeedParty[]) =>
		parties
			.map(
				(party, index) =>
					`${partySeparator(index, parties.length)}${f(party.name).toUpperCase()}, of legal age, ${f(party.civilStatus)}, ${f(party.citizenship)}, with residence and postal address at ${f(party.address)}`
			)
			.join("")

	doc.centred("DEED OF ABSOLUTE SALE OF MOTOR VEHICLE", SIZE_TITLE)
	doc.gap(LH * 0.4)
	doc.label("KNOW ALL MEN BY THESE PRESENTS:")
	doc.paragraph(
		`That ${terms.sellerSubject}, ${partyClauses(data.sellers)}, ${terms.sellerReferredTo} "${terms.seller}", for and in consideration of the sum of ${f(data.priceInWords)} (${f(pesoAmountLabel(data.priceInFigures), "PHP ________")}), Philippine Currency, receipt of which in full is hereby acknowledged from ${partyClauses(data.buyers)}, ${terms.buyerReferredTo} "${terms.buyer}", do hereby SELL, TRANSFER AND CONVEY, in a manner absolute and irrevocable, unto the said ${terms.buyer}, ${terms.heirsPronoun} heirs and assigns, the following motor vehicle, more particularly described as follows:`
	)
	doc.table(
		[
			[`Make: ${data.vehicleMake}`, `Chassis/Serial No.: ${data.vehicleChassisNo}`],
			[`Model/Series: ${data.vehicleModel}`, `Engine/Motor No.: ${data.vehicleEngineNo}`],
			[`Year Model: ${data.vehicleYearModel}`, `Plate No.: ${data.vehiclePlateNo}`],
			[`Body Type: ${data.vehicleBodyType}`, `MV File No.: ${data.vehicleMvFileNo}`],
			[`Color: ${data.vehicleColor}`, `CR No.: ${data.vehicleCrNo}`],
		],
		[200, 200]
	)
	doc.paragraph(terms.warranty)
	doc.paragraph(terms.registration)
	doc.closingWithSignatures(
		`IN WITNESS WHEREOF, we have hereunto set our hands this ${f(data.executionDate)}, at ${notarialVenue(data.notarizationType, data.executionPlace)}.`,
		[
			{
				signers: [
					...data.sellers.map(party => ({ name: party.name, role: "Seller" })),
					...data.buyers.map(party => ({ name: party.name, role: "Buyer" })),
				],
			},
			{
				heading: { text: "SIGNED IN THE PRESENCE OF:", align: "centre" },
				signers: data.witnesses.map(name => ({ name, role: "Witness" })),
			},
		]
	)

	await doc.save(`deed-of-absolute-sale-motor-vehicle-${Date.now()}.pdf`)
}
