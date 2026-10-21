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

function isAffidavit(name: string): boolean {
	return /\baffidavits?\b/i.test(name)
}

/**
 * The three DocOnChain certificates are combos of document type and notarial act.
 * Anything else is template `0`, and Create Project sends that value.
 *
 * 1 — affidavit + jurat
 * 2 — deed of absolute sale of a motor vehicle + acknowledgment
 * 3 — contract affecting land (including a non-vehicle deed of absolute sale) + acknowledgment
 */
export function resolveDoconchainNotarialTemplate(input: {
	documentType?: string | null
	notarizationType?: string | null
}): DoconchainNotarialTemplateId {
	const name = input.documentType?.trim() ?? ""
	const act = input.notarizationType?.trim().toLowerCase() ?? ""
	const acknowledgment = act === "acknowledgment" || act === "acknowledgement"

	if (isAffidavit(name) && act === "jurat") return 1
	if (isMotorVehicleInstrument(name) && acknowledgment) return 2
	if (isLandContractInstrument(name) && acknowledgment) return 3
	return 0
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
