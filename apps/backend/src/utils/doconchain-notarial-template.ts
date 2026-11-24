import { formatDcNotarialDateParts } from "./build-doconchain-document-stamp"
import { pdfApproxPageCount } from "./doconchain-sealed-pdf-heuristic"

/**
 * DocOnChain Create Project `notarial_template` ids (staging, Oct 2026).
 * 0 — default template, used when the act has no dedicated certificate
 * 1 — General Affidavit with Jurat
 * 2 — Deed of Absolute Sale of a motor vehicle
 * 3 — Contract affecting land
 */
export type DoconchainNotarialTemplateId = 0 | 1 | 2 | 3

const ONES = [
	"zero",
	"one",
	"two",
	"three",
	"four",
	"five",
	"six",
	"seven",
	"eight",
	"nine",
	"ten",
	"eleven",
	"twelve",
	"thirteen",
	"fourteen",
	"fifteen",
	"sixteen",
	"seventeen",
	"eighteen",
	"nineteen",
] as const

const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]

function underline(value: string): string {
	return `<u>**${value}**</u>`
}

/** `two` / `twenty-one` — certificate copy uses the word beside the digit. */
export function doconchainCountWord(count: number): string {
	const n = Math.max(0, Math.trunc(count))
	if (n < ONES.length) return ONES[n] ?? String(n)
	if (n < 100) {
		const tens = Math.floor(n / 10)
		const ones = n % 10
		return ones ? `${TENS[tens]}-${ONES[ones]}` : (TENS[tens] ?? String(n))
	}
	return String(n)
}

function isMotorVehicleInstrument(name: string): boolean {
	return /\b(motor\s*vehicles?|motorcycles?|automobiles?|motorcars?)\b/i.test(name)
}

/** Template 3 is the land-contract certificate, not every instrument that mentions land. */
function isLandContractInstrument(name: string): boolean {
	if (isMotorVehicleInstrument(name)) return false
	return /contract affecting land/i.test(name) || /deed of absolute sale/i.test(name)
}

/**
 * The notarial act picks the certificate. An acknowledgment uses the acknowledgment
 * certificate for every document type. Jurat uses the jurat certificate.
 * Oath/affirmation and signature witnessing reuse DocOnChain template `2` (same certificate
 * layout as acknowledgment) with a distinct `document_stamp.title` heading.
 * Other named acts use DocOnChain template `0`. Document type is only a fallback when the act is blank.
 */
export function resolveDoconchainNotarialTemplate(input: {
	documentType?: string | null
	notarizationType?: string | null
}): DoconchainNotarialTemplateId {
	const name = input.documentType?.trim() ?? ""
	const act = (input.notarizationType?.trim() ?? "").toLowerCase().replace(/\s+/g, "_")

	if (act === "jurat") return 1
	if (
		act === "acknowledgment" ||
		act === "acknowledgement" ||
		act === "oath_affirmation" ||
		act === "oath" ||
		act === "affirmation" ||
		act === "signature_witnessing"
	) {
		return 2
	}
	if (act) return 0
	if (isMotorVehicleInstrument(name)) return 2
	if (isLandContractInstrument(name)) return 3
	if (/\baffidavits?\b/i.test(name)) return 1
	return 0
}

/**
 * An affidavit filename selects the jurat certificate only when no act was chosen.
 * Acknowledgment (and every other act) must replace that filename guess before plotting.
 */
export function notarialActReplacesFilenameJurat(input: {
	documentName?: string | null
	documentType?: string | null
	notarizationType?: string | null
}): boolean {
	if (!input.notarizationType?.trim()) return false
	const chosen = resolveDoconchainNotarialTemplate({
		documentType: input.documentType || input.documentName,
		notarizationType: input.notarizationType,
	})
	if (chosen === 1) return false
	const filenameTemplate = resolveDoconchainNotarialTemplate({
		documentType: input.documentName,
	})
	const typeTemplate = resolveDoconchainNotarialTemplate({
		documentType: input.documentType,
	})
	return filenameTemplate === 1 || typeTemplate === 1
}

/**
 * Pages named in the acknowledgment, including the certificate page DocOnChain appends.
 * Falls back to 2 when the PDF page tree is compressed and unreadable.
 */
export function doconchainCertificatePageCount(pdf: Buffer): number {
	const sourcePages = pdfApproxPageCount(pdf)
	if (sourcePages < 1) return 2
	return sourcePages + 1
}

/**
 * DocOnChain `document_stamp.title` — certificate heading on the sealed PDF.
 * Matches partner notarial template samples (e.g. `AFFIRMATION OR OATH`).
 */
export function doconchainCertificateTitle(notarizationType?: string | null): string | null {
	const act = (notarizationType ?? "").trim().toLowerCase().replace(/\s+/g, "_")
	switch (act) {
		case "acknowledgment":
		case "acknowledgement":
			return "ACKNOWLEDGMENT"
		case "jurat":
			return "JURAT"
		case "oath_affirmation":
		case "oath":
		case "affirmation":
			return "AFFIRMATION OR OATH"
		case "copy_certification":
			return "COPY CERTIFICATION"
		case "signature_witnessing":
			return "SIGNATURE WITNESSING"
		case "inspection_request":
			return "INSPECTION REQUEST"
		case "reproduction_request":
			return "REPRODUCTION REQUEST"
		default:
			return null
	}
}

export type DoconchainNotarialCertificate = {
	template: Exclude<DoconchainNotarialTemplateId, 0>
	mainText: string
	additionalTexts?: string[]
}

export function buildDoconchainNotarialCertificate(args: {
	template: Exclude<DoconchainNotarialTemplateId, 0>
	signedAt: Date
	/** Instrument pages including the acknowledgment/jurat page. */
	pageCount: number
	/** Parcels named on template 3. Defaults to one until a parcel count is stored. */
	parcelCount?: number
}): DoconchainNotarialCertificate {
	const date = formatDcNotarialDateParts(args.signedAt)
	const pages = Math.max(1, Math.trunc(args.pageCount))
	const pageWord = doconchainCountWord(pages)
	const pageNoun = pages === 1 ? "page" : "pages"

	if (args.template === 1) {
		return {
			template: 1,
			mainText: `**SUBSCRIBED AND SWORN** to before me through electronic means this ${underline(date.juratDate)}, in accordance with the Rules on Electronic Notarization, with the affiant showing the following competent evidence of identity.`,
		}
	}

	if (args.template === 3) {
		const parcels = Math.max(1, Math.trunc(args.parcelCount ?? 1))
		const parcelWord = doconchainCountWord(parcels)
		const splitDate = `this ${underline(date.ordinalDay)} day of ${underline(date.month)}, 20${underline(date.yearShort)}`
		return {
			template: 3,
			mainText: `**BEFORE ME,** an Electronic Notary Public in the Philippines, the following persons appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, ${splitDate}:`,
			additionalTexts: [
				`They are known to me to be the same persons who executed the foregoing instrument, and acknowledged that the same is their free act and voluntary deed. This instrument consisting of ${underline(pageWord)} (${underline(String(pages))}) ${pageNoun}, including *this page* where the acknowledgment is written, has been signed by the parties and their instrumental witnesses, and sealed with my notarial seal. The instrument involves ${underline(parcelWord)} (${underline(String(parcels))}) ${parcels === 1 ? "parcel" : "parcels"} of land.`,
				`IN WITNESS of the foregoing, I have set my signature and seal on this instrument on ${splitDate}.`,
			],
		}
	}

	const juratDate = underline(date.juratDate)
	return {
		template: 2,
		mainText: `**BEFORE ME,** an Electronic Notary Public in the Philippines, the following persons appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, this ${juratDate}:`,
		additionalTexts: [
			`They are known to me to be the same persons who executed the foregoing instrument and acknowledged that the same is their free act and voluntary deed. This instrument, consisting of ${pageWord} (${pages}) ${pageNoun}, including this page where the acknowledgment is written, has been signed by the parties and their instrumental witnesses.`,
			`IN WITNESS of the foregoing, I have set my signature and seal on this instrument on this ${juratDate}.`,
		],
	}
}
