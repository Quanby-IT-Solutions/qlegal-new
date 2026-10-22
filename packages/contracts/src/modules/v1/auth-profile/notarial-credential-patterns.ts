import { compareCalendarYmd, isCalendarYmd } from "../shared/schemas.js"

/** Supreme Court Roll of Attorneys number (e.g. `29395`). */
export const ROLL_NUMBER_REGEX = /^\d{1,6}$/

/** Notarial Public Number — `NPN-2026-00013` or legacy `0771-25`. */
export const NPN_COMMISSION_REGEX = /^(?:NPN-\d{4}-\d{3,6}|\d{4}-\d{2})$/

/** Professional Tax Receipt number (e.g. `6034312`). */
export const PTR_NUMBER_REGEX = /^\d{6,8}$/

/** IBP membership number (e.g. `583375`). */
export const IBP_NUMBER_REGEX = /^\d{5,7}$/

/**
 * MCLE compliance number — Roman-numeral period, then letters and digits
 * (e.g. `VIII-0012345` or `VIII-CED0012345`).
 */
export const MCLE_NUMBER_REGEX =
	/^(?=[MDCLXVI])M{0,4}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})-[A-Z0-9]{1,20}$/i

export const MCLE_STATUSES = ["newly_admitted", "practicing"] as const
export type McleStatus = (typeof MCLE_STATUSES)[number]

/** ULAS compliance value printed when the lawyer has no ULAS compliance yet. */
export const ULAS_NOT_APPLICABLE = "N/A"

const MONTH_TO_INDEX: Record<string, number> = {
	january: 0,
	jan: 0,
	february: 1,
	feb: 1,
	march: 2,
	mar: 2,
	april: 3,
	apr: 3,
	may: 4,
	june: 5,
	jun: 5,
	july: 6,
	jul: 6,
	august: 7,
	aug: 7,
	september: 8,
	sep: 8,
	sept: 8,
	october: 9,
	oct: 9,
	november: 10,
	nov: 10,
	december: 11,
	dec: 11,
}

function resolveMonthToken(token: string): number | undefined {
	const normalized = token.trim().toLowerCase().replace(/\./g, "")
	return MONTH_TO_INDEX[normalized] ?? MONTH_TO_INDEX[normalized.slice(0, 3)]
}

function isUtcCalendarDate(year: number, monthIndex: number, day: number): boolean {
	const utc = new Date(Date.UTC(year, monthIndex, day))
	return (
		utc.getUTCFullYear() === year && utc.getUTCMonth() === monthIndex && utc.getUTCDate() === day
	)
}

/** IBP membership date for seal (e.g. `Dec 18, 2024 (for 2025)`). */
export function isValidIbpDate(value: string): boolean {
	const trimmed = value.trim()
	const match = /^([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})(?:\s+\(for\s+(\d{4})\))?$/.exec(trimmed)
	if (!match) return false

	const monthIndex = resolveMonthToken(match[1] ?? "")
	if (monthIndex === undefined) return false

	const day = Number(match[2])
	const year = Number(match[3])
	if (!isUtcCalendarDate(year, monthIndex, day)) return false

	const forYear = match[4]
	if (forYear !== undefined && Number(forYear) < year) return false

	return true
}

/** MCLE compliance note — `Valid until MM/DD/YYYY` or exempt admission wording. */
export function isValidMcleComplianceNote(value: string): boolean {
	const raw = value.trim()

	const validUntilSlash = /^valid until\s+(\d{1,2})\/(\d{1,2})\/(\d{4})$/i.exec(raw)
	if (validUntilSlash) {
		const month = Number(validUntilSlash[1]) - 1
		const day = Number(validUntilSlash[2])
		const year = Number(validUntilSlash[3])
		return isUtcCalendarDate(year, month, day)
	}

	const validUntilIso = /^valid until\s+(\d{4}-\d{2}-\d{2})$/i.exec(raw)
	if (validUntilIso?.[1]) {
		return isCalendarYmd(validUntilIso[1])
	}

	const exempt =
		/^MCLE\s+Exempt\s*[—–-]\s*Admitted to the Bar on\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/i.exec(
			raw
		)
	if (exempt) {
		const monthIndex = resolveMonthToken(exempt[2] ?? "")
		if (monthIndex === undefined) return false
		return isUtcCalendarDate(Number(exempt[3]), monthIndex, Number(exempt[1]))
	}

	return false
}

export const NOTARIAL_CREDENTIAL_FIELDS = [
	"rollNumber",
	"rollDate",
	"commissionNumber",
	"commissionExpiry",
	"ptrNumber",
	"ptrLocation",
	"ptrDate",
	"ibpNumber",
	"ibpDate",
	"ibpChapter",
	"mcleStatus",
	"mclePeriod",
	"mcleNumber",
	"mcleDate",
	"officeAddress",
	"commissionArea",
	"ulasCompliance",
	"ulasNote",
	"ulasDate",
] as const

export type NotarialCredentialField = (typeof NOTARIAL_CREDENTIAL_FIELDS)[number]

export type NotarialCredentialInput = Partial<Record<NotarialCredentialField, string | undefined>>

export type NotarialCredentialIssue = {
	field: NotarialCredentialField
	message: string
}

function trimOptional(value: string | undefined): string {
	return value?.trim() ?? ""
}

function pushCalendarDateIssue(
	issues: NotarialCredentialIssue[],
	field: NotarialCredentialField,
	label: string,
	value: string
) {
	if (!value) return
	if (!isCalendarYmd(value)) {
		issues.push({
			field,
			message: `${label} must be a valid date (YYYY-MM-DD).`,
		})
	}
}

/** Validates non-empty notarial credential fields against Supreme Court / seal formats. */
export function collectNotarialCredentialIssues(
	input: NotarialCredentialInput
): NotarialCredentialIssue[] {
	const issues: NotarialCredentialIssue[] = []

	const rollNumber = trimOptional(input.rollNumber)
	if (rollNumber && !ROLL_NUMBER_REGEX.test(rollNumber)) {
		issues.push({
			field: "rollNumber",
			message: "Enter a valid Roll of Attorneys number (1–6 digits, e.g. 29395).",
		})
	}

	const rollDate = trimOptional(input.rollDate)
	pushCalendarDateIssue(issues, "rollDate", "Commission start date", rollDate)

	const commissionNumber = trimOptional(input.commissionNumber)
	if (commissionNumber && !NPN_COMMISSION_REGEX.test(commissionNumber)) {
		issues.push({
			field: "commissionNumber",
			message: "Enter a valid NPN (e.g. NPN-2026-00013 or 0771-25).",
		})
	}

	const commissionExpiry = trimOptional(input.commissionExpiry)
	pushCalendarDateIssue(issues, "commissionExpiry", "Commission valid until", commissionExpiry)

	if (
		rollDate &&
		commissionExpiry &&
		isCalendarYmd(rollDate) &&
		isCalendarYmd(commissionExpiry) &&
		compareCalendarYmd(commissionExpiry, rollDate) < 0
	) {
		issues.push({
			field: "commissionExpiry",
			message: "Commission valid until must be on or after the commission start date.",
		})
	}

	const ptrNumber = trimOptional(input.ptrNumber)
	if (ptrNumber && !PTR_NUMBER_REGEX.test(ptrNumber)) {
		issues.push({
			field: "ptrNumber",
			message: "Enter a valid PTR number (6–8 digits, e.g. 6034312).",
		})
	}

	const ptrLocation = trimOptional(input.ptrLocation)
	if (ptrLocation && ptrLocation.length < 2) {
		issues.push({
			field: "ptrLocation",
			message: "PTR place of issuance is too short (e.g. Mandaluyong City).",
		})
	}

	const ptrDate = trimOptional(input.ptrDate)
	pushCalendarDateIssue(issues, "ptrDate", "PTR date", ptrDate)

	const ibpNumber = trimOptional(input.ibpNumber)
	if (ibpNumber && !IBP_NUMBER_REGEX.test(ibpNumber)) {
		issues.push({
			field: "ibpNumber",
			message: "Enter a valid IBP membership number (5–7 digits, e.g. 583375).",
		})
	}

	const ibpDate = trimOptional(input.ibpDate)
	if (ibpDate && !isValidIbpDate(ibpDate)) {
		issues.push({
			field: "ibpDate",
			message: "Enter a valid IBP date (e.g. Dec 18, 2024 (for 2025)).",
		})
	}

	const ibpChapter = trimOptional(input.ibpChapter)
	if (ibpChapter && ibpChapter.length < 2) {
		issues.push({
			field: "ibpChapter",
			message: "IBP chapter is too short (e.g. Albay Chapter).",
		})
	}

	const mcleStatus = trimOptional(input.mcleStatus)
	if (mcleStatus && !(MCLE_STATUSES as readonly string[]).includes(mcleStatus)) {
		issues.push({
			field: "mcleStatus",
			message: "Choose Newly Admitted or Practicing Lawyer.",
		})
	}

	const mclePeriod = trimOptional(input.mclePeriod)
	if (mclePeriod && !isValidMcleComplianceNote(mclePeriod)) {
		issues.push({
			field: "mclePeriod",
			message:
				"Enter a valid MCLE note (e.g. Valid until 12/30/2026 or MCLE Exempt — Admitted to the Bar on 24 January 2025).",
		})
	}

	const mcleNumber = trimOptional(input.mcleNumber)
	if (mcleNumber && !MCLE_NUMBER_REGEX.test(mcleNumber)) {
		issues.push({
			field: "mcleNumber",
			message:
				"Enter the MCLE compliance no. with its Roman-numeral compliance period (e.g. VIII-0012345 or VIII-CED0012345).",
		})
	}

	const mcleDate = trimOptional(input.mcleDate)
	pushCalendarDateIssue(
		issues,
		"mcleDate",
		mcleStatus === "newly_admitted" ? "Date of admission" : "Date of MCLE compliance",
		mcleDate
	)

	const officeAddress = trimOptional(input.officeAddress)
	if (officeAddress && officeAddress.length < 5) {
		issues.push({
			field: "officeAddress",
			message: "Business / notary address is too short.",
		})
	}

	const commissionArea = trimOptional(input.commissionArea)
	if (commissionArea && commissionArea.length < 2) {
		issues.push({
			field: "commissionArea",
			message: "Commission area is too short (e.g. Legazpi Albay).",
		})
	}

	const ulasCompliance = trimOptional(input.ulasCompliance)
	if (ulasCompliance && ulasCompliance.length < 2) {
		issues.push({
			field: "ulasCompliance",
			message: "Enter your ULAS compliance, or N/A if you have none yet.",
		})
	}

	// The note and the date are optional; a date that is typed must still be a date.
	pushCalendarDateIssue(issues, "ulasDate", "ULAS date", trimOptional(input.ulasDate))

	return issues
}
