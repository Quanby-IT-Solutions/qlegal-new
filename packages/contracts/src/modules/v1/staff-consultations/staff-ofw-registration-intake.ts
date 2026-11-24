import { LEGAL_EXPERTISE_FIELDS } from "../auth-profile/legal-expertise-fields.js"

/** Messaging apps asked on the external consultation-booking registration form. */
export const STAFF_OFW_PHONE_MESSAGING_OPTIONS = [
	"whatsapp",
	"viber",
	"both",
	"none",
] as const

export type StaffOfwPhoneMessaging = (typeof STAFF_OFW_PHONE_MESSAGING_OPTIONS)[number]

export const STAFF_OFW_PHONE_MESSAGING_LABELS: Record<StaffOfwPhoneMessaging, string> = {
	whatsapp: "WhatsApp",
	viber: "Viber",
	both: "Both",
	none: "None",
}

/**
 * External consultation-booking area labels → platform {@link LEGAL_EXPERTISE_FIELDS}.
 * Unmapped labels are kept as free-text so transcription stays faithful.
 */
export const STAFF_OFW_EXTERNAL_PRACTICE_AREA_ALIASES: Record<string, string> = {
	"administrative law": "Government & Administrative Law",
	"arbitration (ciac)": "Special Legal Services",
	banking: "Corporate & Commercial Law",
	"banking & finance law": "Corporate & Commercial Law",
	"business advisory": "Corporate & Commercial Law",
	"civil & family law": "Civil & Family Law",
	"civil law": "Civil & Family Law",
	"commercial law": "Corporate & Commercial Law",
	construction: "Real Estate & Construction",
	"corporate & commercial law": "Corporate & Commercial Law",
	"corporate law": "Corporate & Commercial Law",
	"criminal law": "Criminal Law",
	"cyber & data privacy law": "Special Legal Services",
	"estate & succession law": "Civil & Family Law",
	"estate settlement, mining": "Special Legal Services",
	"family law": "Civil & Family Law",
	"general litigation": "Civil & Family Law",
	"government & administrative law": "Government & Administrative Law",
	"immigration & nationality": "Immigration & Nationality",
	"immigration law": "Immigration & Nationality",
	"intellectual property & creative industries": "Intellectual Property & Creative Industries",
	"intellectual property law": "Intellectual Property & Creative Industries",
	"labor & employment law": "Labor & Employment Law",
	"labor law": "Labor & Employment Law",
	"property & real estate law": "Real Estate & Construction",
	"real estate & construction": "Real Estate & Construction",
	"special legal services": "Special Legal Services",
	"taxation & regulatory compliance": "Taxation & Regulatory Compliance",
}

const PRESET_SET = new Set<string>(LEGAL_EXPERTISE_FIELDS)

/** Map an external / typed practice-area label onto a platform preset when possible. */
export function mapStaffOfwPracticeArea(label: string): string {
	const trimmed = label.trim()
	if (!trimmed) return trimmed
	if (PRESET_SET.has(trimmed)) return trimmed
	const mapped = STAFF_OFW_EXTERNAL_PRACTICE_AREA_ALIASES[trimmed.toLowerCase()]
	return mapped ?? trimmed
}

export function mapStaffOfwPracticeAreas(labels: string[]): string[] {
	const out: string[] = []
	const seen = new Set<string>()
	for (const label of labels) {
		const mapped = mapStaffOfwPracticeArea(label)
		if (!mapped || seen.has(mapped)) continue
		seen.add(mapped)
		out.push(mapped)
	}
	return out
}

export type StaffOfwRegistrationIntakeFields = {
	countryOfResidence: string
	areasOfPractice: string[]
	legalConcern: string
	phone1CountryCode: string
	phone1: string
	phone1Messaging: StaffOfwPhoneMessaging
	phone2CountryCode?: string
	phone2?: string
	phone2Messaging?: StaffOfwPhoneMessaging
	jobTitle?: string
	company?: string
	registrationPreferredTimesNote?: string
}

function messagingLabel(value: StaffOfwPhoneMessaging | undefined): string | null {
	if (!value) return null
	return STAFF_OFW_PHONE_MESSAGING_LABELS[value]
}

function formatPhoneLine(
	label: string,
	countryCode: string | undefined,
	number: string | undefined,
	messaging: StaffOfwPhoneMessaging | undefined
): string | null {
	const digits = number?.trim()
	if (!digits) return null
	const code = countryCode?.trim() || ""
	const msg = messagingLabel(messaging)
	const phone = code ? `${code} ${digits}` : digits
	return msg ? `${label}: ${phone} (${msg})` : `${label}: ${phone}`
}

export const STAFF_OFW_REGISTRATION_NOTES_HEADER = "OFW / International registration intake"

/** Parsed display fields from {@link formatStaffOfwRegistrationNotes} (phones keep messaging text). */
export type ParsedStaffOfwRegistrationNotes = {
	countryOfResidence: string | null
	areasOfPractice: string | null
	registrationPreferredTimesNote: string | null
	phone1: string | null
	phone2: string | null
	jobTitle: string | null
	company: string | null
}

/** Stable plain-text intake block stored on appointment.notes. */
export function formatStaffOfwRegistrationNotes(input: StaffOfwRegistrationIntakeFields): string {
	const areas = mapStaffOfwPracticeAreas(input.areasOfPractice)
	const lines: string[] = [
		STAFF_OFW_REGISTRATION_NOTES_HEADER,
		`Country of residence: ${input.countryOfResidence.trim()}`,
		`Areas of practice: ${areas.join(", ")}`,
	]

	const preferred = input.registrationPreferredTimesNote?.trim()
	if (preferred) {
		lines.push(`Registration preferred times: ${preferred}`)
	}

	const phone1 = formatPhoneLine(
		"Phone 1",
		input.phone1CountryCode,
		input.phone1,
		input.phone1Messaging
	)
	if (phone1) lines.push(phone1)

	const phone2 = formatPhoneLine(
		"Phone 2",
		input.phone2CountryCode,
		input.phone2,
		input.phone2Messaging
	)
	if (phone2) lines.push(phone2)

	const job = input.jobTitle?.trim()
	if (job) lines.push(`Job title: ${job}`)

	const company = input.company?.trim()
	if (company) lines.push(`Company: ${company}`)

	return lines.join("\n")
}

function valueAfterLabel(line: string, label: string): string | null {
	const prefix = `${label}:`
	if (!line.startsWith(prefix)) return null
	const value = line.slice(prefix.length).trim()
	return value || null
}

/**
 * Parse the labeled notes block written by {@link formatStaffOfwRegistrationNotes}.
 * Returns null when the header is missing (non-OFW free-text notes).
 */
export function parseStaffOfwRegistrationNotes(
	notes: string | null | undefined
): ParsedStaffOfwRegistrationNotes | null {
	const text = notes?.trim()
	if (!text) return null
	const lines = text
		.split(/\r?\n/)
		.map(line => line.trim())
		.filter(Boolean)
	if (lines[0] !== STAFF_OFW_REGISTRATION_NOTES_HEADER) return null

	const parsed: ParsedStaffOfwRegistrationNotes = {
		countryOfResidence: null,
		areasOfPractice: null,
		registrationPreferredTimesNote: null,
		phone1: null,
		phone2: null,
		jobTitle: null,
		company: null,
	}

	for (const line of lines.slice(1)) {
		const country = valueAfterLabel(line, "Country of residence")
		if (country) {
			parsed.countryOfResidence = country
			continue
		}
		const areas = valueAfterLabel(line, "Areas of practice")
		if (areas) {
			parsed.areasOfPractice = areas
			continue
		}
		const preferred = valueAfterLabel(line, "Registration preferred times")
		if (preferred) {
			parsed.registrationPreferredTimesNote = preferred
			continue
		}
		const phone1 = valueAfterLabel(line, "Phone 1")
		if (phone1) {
			parsed.phone1 = phone1
			continue
		}
		const phone2 = valueAfterLabel(line, "Phone 2")
		if (phone2) {
			parsed.phone2 = phone2
			continue
		}
		const job = valueAfterLabel(line, "Job title")
		if (job) {
			parsed.jobTitle = job
			continue
		}
		const company = valueAfterLabel(line, "Company")
		if (company) {
			parsed.company = company
		}
	}

	return parsed
}

/** Best-effort E.164 from dial code + national number (digits only). */
export function staffOfwPhoneToE164(countryCode: string, nationalNumber: string): string | null {
	const codeDigits = countryCode.replace(/\D/g, "")
	const numberDigits = nationalNumber.replace(/\D/g, "")
	if (!codeDigits || !numberDigits) return null
	return `+${codeDigits}${numberDigits}`
}
