import type { HyperVergeLogsApiResponse } from "./hyperverge-kyc-logs.service"

const ID_TYPE_FIELD_KEYS = [
	"documentType",
	"document_type",
	"idType",
	"id_type",
	"typeOfId",
	"type_of_id",
	"cardType",
	"card_type",
	"idDocumentType",
	"id_document_type",
	"documentName",
	"document_name",
	"docType",
	"doc_type",
	"idName",
	"id_name",
] as const

const EXPIRY_FIELD_KEYS = [
	"expiryDate",
	"expiry_date",
	"expirationDate",
	"expiration_date",
	"dateOfExpiration",
	"date_of_expiration",
	"validUntil",
	"valid_until",
	"validUpto",
	"valid_upto",
	"dateOfExpiry",
	"date_of_expiry",
	"dateExpiry",
	"date_expiry",
	"licenseExpiry",
	"license_expiry",
	"dlExpiry",
	"dl_expiry",
	"doe",
	"expDate",
	"exp_date",
] as const

const ID_NUMBER_FIELD_KEYS = [
	"idNumber",
	"id_number",
	"idNo",
	"id_no",
	"documentNumber",
	"document_number",
	"documentNo",
	"document_no",
	"cardNumber",
	"card_number",
	"passportNumber",
	"passport_number",
	"passportNo",
	"passport_no",
	"licenseNumber",
	"license_number",
	"licenseNo",
	"license_no",
	"dlNumber",
	"dl_number",
	"pcn",
	"crn",
	"umidNumber",
	"umid_number",
	"sssNumber",
	"sss_number",
	"prcNumber",
	"prc_number",
	"registrationNumber",
	"registration_number",
] as const

const ISSUE_DATE_FIELD_KEYS = [
	"dateOfIssue",
	"date_of_issue",
	"issueDate",
	"issue_date",
	"dateOfIssuance",
	"date_of_issuance",
	"issuedDate",
	"issued_date",
	"issuedOn",
	"issued_on",
	"doi",
] as const

const PLACE_OF_ISSUE_FIELD_KEYS = [
	"placeOfIssue",
	"place_of_issue",
	"placeOfIssuance",
	"place_of_issuance",
	"issuingAuthority",
	"issuing_authority",
	"issuingOffice",
	"issuing_office",
	"issuedAt",
	"issued_at",
	"authority",
] as const

const COUNTRY_FIELD_KEYS = [
	"countryCode",
	"country_code",
	"countryId",
	"country_id",
	"country",
	"issuingCountry",
	"issuing_country",
	"nationality",
	"nationalityCode",
	"nationality_code",
] as const

const NATIONALITY_FIELD_KEYS = [
	"nationality",
	"nationalityName",
	"nationality_name",
	"citizenOf",
	"citizen_of",
] as const

const FULL_NAME_FIELD_KEYS = [
	"fullName",
	"full_name",
	"name",
	"completeName",
	"complete_name",
	"legalName",
	"legal_name",
	"cardName",
	"card_name",
	"cardholderName",
	"cardholder_name",
] as const

const FIRST_NAME_FIELD_KEYS = [
	"firstName",
	"first_name",
	"givenName",
	"given_name",
	"givenNames",
	"given_names",
	"firstname",
] as const

const MIDDLE_NAME_FIELD_KEYS = [
	"middleName",
	"middle_name",
	"middleInitial",
	"middle_initial",
	"middleNames",
	"middle_names",
] as const

const LAST_NAME_FIELD_KEYS = [
	"lastName",
	"last_name",
	"surname",
	"familyName",
	"family_name",
	"lastname",
] as const

const PLACEHOLDER_NAME_VALUES = new Set([
	"",
	"-",
	".",
	"_",
	"n/a",
	"na",
	"none",
	"null",
	"undefined",
	"unknown",
	"user",
	"test",
])

export type LegalNameFromOcr = {
	firstName: string
	middleName: string
	lastName: string
	displayName: string
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

/** HyperVerge workflow step names (e.g. "ID Card Validation front") — not the government ID type. */
export function isGenericHypervergeValidationModuleName(raw: string): boolean {
	const normalized = raw.trim().toLowerCase()
	if (!normalized) return true
	if (/^id\s*card\s*validation\b/i.test(raw.trim())) return true
	if (/\bvalidation\b/.test(normalized) && /\b(id|card|document|ocr)\b/.test(normalized)) {
		return true
	}
	if (normalized === "id_validation" || normalized === "id validation") return true
	return false
}

function normalizeFieldName(field: string): string {
	return field.toLowerCase().replace(/[_\s-]/g, "")
}

const NORMALIZED_EXPIRY_KEYS = new Set(EXPIRY_FIELD_KEYS.map(normalizeFieldName))
const NORMALIZED_ID_TYPE_KEYS = new Set(ID_TYPE_FIELD_KEYS.map(normalizeFieldName))

/** Nested HyperVerge OCR field keys — `value` is normalized; others may retain printed order. */
const OCR_NESTED_STRING_KEYS = [
	"rawValue",
	"ocrValue",
	"text",
	"formattedValue",
	"raw",
	"originalValue",
	"value",
] as const

function extractOcrValue(fieldValue: unknown): string | undefined {
	if (typeof fieldValue === "string" && fieldValue.trim()) {
		return fieldValue.trim()
	}
	if (fieldValue && typeof fieldValue === "object" && "value" in fieldValue) {
		const nested = (fieldValue as { value: unknown }).value
		if (typeof nested === "string" && nested.trim()) {
			return nested.trim()
		}
	}
	return undefined
}

/** Collect every string candidate from a HyperVerge OCR field (printed + normalized). */
function collectOcrStringCandidates(fieldValue: unknown): string[] {
	const out: string[] = []
	const seen = new Set<string>()
	const add = (raw: string | undefined) => {
		if (!raw) return
		const trimmed = raw.trim()
		if (!trimmed || seen.has(trimmed)) return
		seen.add(trimmed)
		out.push(trimmed)
	}

	if (typeof fieldValue === "string") {
		add(fieldValue)
		return out
	}

	if (fieldValue && typeof fieldValue === "object") {
		const obj = fieldValue as Record<string, unknown>
		for (const key of OCR_NESTED_STRING_KEYS) {
			if (key in obj && typeof obj[key] === "string") {
				add(obj[key] as string)
			}
		}
	}

	return out
}

function isIsoYmdCandidate(raw: string): boolean {
	return /^\d{4}-\d{2}-\d{2}/.test(raw.trim())
}

function isSlashOrDashDateCandidate(raw: string): boolean {
	return /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.test(raw.trim())
}

/** True when two YMD strings differ only by swapping month and day (e.g. 2030-04-09 vs 2030-09-04). */
function areDayMonthSwappedYmd(a: string, b: string): boolean {
	const [y1, m1, d1] = a.split("-").map(Number)
	const [y2, m2, d2] = b.split("-").map(Number)
	if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return false
	return y1 === y2 && m1 === d2 && d1 === m2 && m1 !== m2
}

/**
 * Pick the best expiry YMD when HyperVerge returns multiple representations.
 * Prefer slash/dash strings (printed ID order) over conflicting ISO day/month swaps.
 */
function pickBestExpiryYmd(candidates: readonly string[]): string | null {
	const parsed = candidates
		.map(raw => ({ raw, ymd: normalizeExpiryToYmd(raw) }))
		.filter((entry): entry is { raw: string; ymd: string } => entry.ymd !== null)

	if (parsed.length === 0) return null
	if (parsed.length === 1) return parsed[0]!.ymd

	const slashDash = parsed.filter(entry => isSlashOrDashDateCandidate(entry.raw))
	const iso = parsed.filter(entry => isIsoYmdCandidate(entry.raw))

	for (const sd of slashDash) {
		for (const isoEntry of iso) {
			if (areDayMonthSwappedYmd(sd.ymd, isoEntry.ymd)) {
				return sd.ymd
			}
		}
	}

	if (slashDash.length > 0) return slashDash[0]!.ymd
	return parsed[0]!.ymd
}

function collectExpiryCandidatesFromOcr(ocrData: Record<string, unknown>): string[] {
	const candidates: string[] = []
	const seen = new Set<string>()
	const addAll = (values: string[]) => {
		for (const value of values) {
			const trimmed = value.trim()
			if (!trimmed || seen.has(trimmed)) continue
			seen.add(trimmed)
			candidates.push(trimmed)
		}
	}

	for (const variation of EXPIRY_FIELD_KEYS) {
		if (variation in ocrData) {
			addAll(collectOcrStringCandidates(ocrData[variation]))
		}
	}

	const normalizedOcrData = new Map<string, unknown>()
	for (const [key, value] of Object.entries(ocrData)) {
		normalizedOcrData.set(normalizeFieldName(key), value)
	}

	for (const variation of EXPIRY_FIELD_KEYS) {
		const normalized = normalizeFieldName(variation)
		if (normalizedOcrData.has(normalized)) {
			addAll(collectOcrStringCandidates(normalizedOcrData.get(normalized)))
		}
	}

	return candidates
}

function extractFieldFromOcr(
	ocrData: Record<string, unknown>,
	fieldVariations: readonly string[]
): string | undefined {
	for (const variation of fieldVariations) {
		if (variation in ocrData) {
			const extracted = extractOcrValue(ocrData[variation])
			if (extracted) return extracted
		}
	}

	const normalizedOcrData = new Map<string, unknown>()
	for (const [key, value] of Object.entries(ocrData)) {
		normalizedOcrData.set(normalizeFieldName(key), value)
	}

	for (const variation of fieldVariations) {
		const normalized = normalizeFieldName(variation)
		if (normalizedOcrData.has(normalized)) {
			const extracted = extractOcrValue(normalizedOcrData.get(normalized))
			if (extracted) return extracted
		}
	}

	return undefined
}

/**
 * Normalize OCR expiry strings to `YYYY-MM-DD` for profile storage.
 *
 * HyperVerge slash/dash dates use DD/MM/YYYY (e.g. `09-08-2029` → August 9).
 * When both parts are ≤ 12, default to day-first. Use `pickBestExpiryYmd` when HyperVerge
 * also returns a conflicting ISO date.
 */
export function normalizeExpiryToYmd(raw: string): string | null {
	const trimmed = raw.trim()
	if (!trimmed) return null

	if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
		const ymd = trimmed.slice(0, 10)
		const [y, m, d] = ymd.split("-").map(Number)
		if (
			y !== undefined &&
			m !== undefined &&
			d !== undefined &&
			y > 0 &&
			m >= 1 &&
			m <= 12 &&
			d >= 1 &&
			d <= 31
		) {
			return ymd
		}
		return null
	}

	const dashMatch = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(trimmed)
	if (dashMatch) {
		const a = Number(dashMatch[1])
		const b = Number(dashMatch[2])
		const year = Number(dashMatch[3])
		if (!year || year < 1900 || year > 2100) return null
		let month: number
		let day: number
		if (a > 12) {
			day = a
			month = b
		} else if (b > 12) {
			month = a
			day = b
		} else {
			// Ambiguous dash dates: DD/MM/YYYY (HyperVerge OCR default).
			day = a
			month = b
		}
		if (month < 1 || month > 12 || day < 1 || day > 31) return null
		return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
	}

	const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed)
	if (slashMatch) {
		const a = Number(slashMatch[1])
		const b = Number(slashMatch[2])
		const year = Number(slashMatch[3])
		if (!year || year < 1900 || year > 2100) return null
		let month: number
		let day: number
		if (a > 12) {
			day = a
			month = b
		} else if (b > 12) {
			month = a
			day = b
		} else {
			// Ambiguous slash dates: DD/MM/YYYY (HyperVerge OCR default).
			day = a
			month = b
		}
		if (month < 1 || month > 12 || day < 1 || day > 31) return null
		return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
	}

	return null
}

function isExpiryFieldKey(key: string): boolean {
	const normalized = normalizeFieldName(key)
	if (normalized.startsWith("invalid")) return false
	return NORMALIZED_EXPIRY_KEYS.has(normalized)
}

function isIdTypeFieldKey(key: string): boolean {
	return NORMALIZED_ID_TYPE_KEYS.has(normalizeFieldName(key))
}

function idTypeFromKeyValueEntry(entry: Record<string, unknown>): string | null {
	const name = entry.fieldName ?? entry.name ?? entry.key ?? entry.label ?? entry.field
	if (typeof name !== "string" || !isIdTypeFieldKey(name)) return null
	const raw = extractOcrValue(entry.value ?? entry.fieldValue ?? entry.text)
	return raw?.trim() ? raw.trim() : null
}

/** Deep-scan HyperVerge payload for document-type fields. */
export function findIdTypeInNode(node: unknown): string | null {
	const maxDepth = 10
	const maxNodes = 2000
	let visited = 0

	const walk = (n: unknown, depth: number): string | null => {
		if (visited++ > maxNodes || depth > maxDepth) return null

		if (Array.isArray(n)) {
			for (const item of n) {
				if (isRecord(item)) {
					const fromKv = idTypeFromKeyValueEntry(item)
					if (fromKv) return fromKv
				}
				const found = walk(item, depth + 1)
				if (found) return found
			}
			return null
		}

		if (!isRecord(n)) return null

		for (const [key, value] of Object.entries(n)) {
			if (isIdTypeFieldKey(key)) {
				const raw = extractOcrValue(value)
				if (raw?.trim()) return raw.trim()
			}
		}

		for (const value of Object.values(n)) {
			const found = walk(value, depth + 1)
			if (found) return found
		}

		return null
	}

	return walk(node, 0)
}

export function extractIdTypeFromOcr(ocr: Record<string, unknown>): string | null {
	const raw = extractFieldFromOcr(ocr, ID_TYPE_FIELD_KEYS)
	if (raw?.trim()) return raw.trim()
	return findIdTypeInNode(ocr)
}

function extractIdTypeFromModuleName(module: unknown): string | null {
	if (typeof module !== "string" || !module.trim()) return null
	if (isGenericHypervergeValidationModuleName(module)) return null

	const normalized = module.toLowerCase()
	if (
		normalized.includes("passport") ||
		normalized.includes("license") ||
		normalized.includes("licen") ||
		normalized.includes("national") ||
		normalized.includes("philid") ||
		normalized.includes("philsys") ||
		normalized.includes("umid") ||
		normalized.includes("sss") ||
		normalized.includes("prc") ||
		normalized.includes("postal") ||
		normalized.includes("voter")
	) {
		return module.trim()
	}
	return null
}

function pickOcrFieldsFromLogEntry(entry: Record<string, unknown>): Record<string, unknown> | null {
	return findOcrFieldsDeep(entry)
}

/** Parse government ID type from Logs API response (module OCR + deep fallback). */
export function extractIdTypeFromLogs(logs: HyperVergeLogsApiResponse): string | null {
	const result = logs.result
	if (isRecord(result) && Array.isArray(result.results)) {
		for (const entry of result.results) {
			if (!isRecord(entry)) continue
			const fields = pickOcrFieldsFromLogEntry(entry)
			if (fields) {
				const fromOcr = extractIdTypeFromOcr(fields)
				if (fromOcr) return fromOcr
			}
		}

		for (const entry of result.results) {
			if (!isRecord(entry)) continue
			const fromModule =
				extractIdTypeFromModuleName(entry.module) ?? extractIdTypeFromModuleName(entry.moduleId)
			if (fromModule) return fromModule
		}
	}

	const ocr = pickOcrFieldsFromLogs(logs)
	if (ocr) {
		const fromOcr = extractIdTypeFromOcr(ocr)
		if (fromOcr) return fromOcr
	}

	return findIdTypeInNode(logs)
}

function expiryFromKeyValueEntry(entry: Record<string, unknown>): string | null {
	const name = entry.fieldName ?? entry.name ?? entry.key ?? entry.label ?? entry.field
	if (typeof name !== "string" || !isExpiryFieldKey(name)) return null
	const candidates = [
		...collectOcrStringCandidates(entry.value),
		...collectOcrStringCandidates(entry.fieldValue),
		...collectOcrStringCandidates(entry.text),
	]
	return pickBestExpiryYmd(candidates)
}

/** Deep-scan HyperVerge payload for any expiry-like field (fallback when module OCR shape differs). */
export function findExpiryDateInNode(node: unknown): string | null {
	const maxDepth = 10
	const maxNodes = 2000
	let visited = 0

	const walk = (n: unknown, depth: number): string | null => {
		if (visited++ > maxNodes || depth > maxDepth) return null

		if (Array.isArray(n)) {
			for (const item of n) {
				if (isRecord(item)) {
					const fromKv = expiryFromKeyValueEntry(item)
					if (fromKv) return fromKv
				}
				const found = walk(item, depth + 1)
				if (found) return found
			}
			return null
		}

		if (!isRecord(n)) return null

		for (const [key, value] of Object.entries(n)) {
			if (isExpiryFieldKey(key)) {
				const ymd = pickBestExpiryYmd(collectOcrStringCandidates(value))
				if (ymd) return ymd
			}
		}

		for (const value of Object.values(n)) {
			const found = walk(value, depth + 1)
			if (found) return found
		}

		return null
	}

	return walk(node, 0)
}

export function extractExpiryDateFromOcr(ocr: Record<string, unknown>): string | null {
	const fromFields = pickBestExpiryYmd(collectExpiryCandidatesFromOcr(ocr))
	if (fromFields) return fromFields
	return findExpiryDateInNode(ocr)
}

export function extractIdNumberFromOcr(ocr: Record<string, unknown>): string | null {
	return extractFieldFromOcr(ocr, ID_NUMBER_FIELD_KEYS)?.trim() || null
}

/** Issue date as `YYYY-MM-DD` (same day-first parsing as expiry). */
export function extractIdIssueDateFromOcr(ocr: Record<string, unknown>): string | null {
	const raw = extractFieldFromOcr(ocr, ISSUE_DATE_FIELD_KEYS)
	return raw ? normalizeExpiryToYmd(raw) : null
}

export function extractIdPlaceOfIssueFromOcr(ocr: Record<string, unknown>): string | null {
	return extractFieldFromOcr(ocr, PLACE_OF_ISSUE_FIELD_KEYS)?.trim() || null
}

/**
 * Passport / ID issuing country from OCR (`countryCode`, `countryId`, nationality, MRZ).
 * Used to distinguish Philippine vs foreign passports when HyperVerge returns `idType: passport`.
 */
export function extractIdCountryFromOcr(ocr: Record<string, unknown>): string | null {
	const direct = extractFieldFromOcr(ocr, COUNTRY_FIELD_KEYS)?.trim()
	if (direct) return direct

	const mrz = extractFieldFromOcr(ocr, ["mrzString", "mrz_string", "mrz2", "mrz"])
	if (mrz) {
		// TD3 passport MRZ line 2: passportNo(9) + check + nationality(3) …
		const mrz2Nationality = /^[A-Z0-9<]{9}\d([A-Z]{3})/i.exec(mrz.replace(/\s+/g, ""))
		if (mrz2Nationality?.[1]) return mrz2Nationality[1].toUpperCase()
		// TD3 line 1: P<XXX… issuing state
		const mrz1Issuer = /^P[<A-Z]([A-Z]{3})/i.exec(mrz.replace(/\s+/g, ""))
		if (mrz1Issuer?.[1]) return mrz1Issuer[1].toUpperCase()
	}

	if (isRecord(ocr.userDetails)) {
		const fromUserDetails = extractIdCountryFromOcr(ocr.userDetails)
		if (fromUserDetails) return fromUserDetails
	}
	if (isRecord(ocr.mergedFields)) {
		const fromMerged = extractIdCountryFromOcr(ocr.mergedFields)
		if (fromMerged) return fromMerged
	}

	return null
}

/** Printed nationality (e.g. "REPUBLIC OF CHINA") for certificate place-of-issue fallback. */
export function extractIdNationalityFromOcr(ocr: Record<string, unknown>): string | null {
	const direct = extractFieldFromOcr(ocr, NATIONALITY_FIELD_KEYS)?.trim()
	if (direct) return direct
	if (isRecord(ocr.userDetails)) {
		const nested = extractIdNationalityFromOcr(ocr.userDetails)
		if (nested) return nested
	}
	if (isRecord(ocr.mergedFields)) {
		const nested = extractIdNationalityFromOcr(ocr.mergedFields)
		if (nested) return nested
	}
	return null
}

/** Country from Logs API (module OCR + `userDetails`). */
export function extractIdCountryFromLogs(logs: HyperVergeLogsApiResponse): string | null {
	const ocr = pickOcrFieldsFromLogs(logs)
	if (ocr) {
		const fromOcr = extractIdCountryFromOcr(ocr)
		if (fromOcr) return fromOcr
	}
	const result = logs.result
	if (isRecord(result) && isRecord(result.userDetails)) {
		const fromUserDetails = extractIdCountryFromOcr(result.userDetails)
		if (fromUserDetails) return fromUserDetails
	}
	return null
}

/** Parse expiry from Logs API response (module OCR + deep fallback). */
export function extractExpiryDateFromLogs(logs: HyperVergeLogsApiResponse): string | null {
	const ocr = pickOcrFieldsFromLogs(logs)
	if (ocr) {
		const fromOcr = extractExpiryDateFromOcr(ocr)
		if (fromOcr) return fromOcr
	}
	return findExpiryDateInNode(logs)
}

function sanitizeNamePart(raw: string | undefined | null): string | null {
	if (!raw) return null
	const collapsed = raw.replace(/\s+/g, " ").trim()
	if (!collapsed) return null
	if (PLACEHOLDER_NAME_VALUES.has(collapsed.toLowerCase())) return null
	return collapsed
}

function composeLegalDisplayName(parts: {
	firstName: string
	middleName?: string
	lastName: string
}): string {
	return [parts.firstName, parts.middleName?.trim() ?? "", parts.lastName]
		.map(p => p.trim())
		.filter(Boolean)
		.join(" ")
}

/** Multi-token surname particles that precede the maternal/core surname (e.g. DE LA RAMA). */
const COMPOUND_SURNAME_PREFIXES: ReadonlyArray<readonly string[]> = [
	["de", "la"],
	["de", "los"],
	["de", "las"],
	["van", "der"],
	["van", "den"],
	["van", "de"],
]

/** Single-token particles glued onto the following surname token. */
const SURNAME_PARTICLES = new Set([
	"de",
	"del",
	"dela",
	"des",
	"di",
	"du",
	"van",
	"von",
	"san",
	"santa",
	"sta",
	"sto",
	"st.",
])

/**
 * Split tokens before the paternal last name into given name(s) + maternal middle.
 * Keeps multi-word given names in firstName and compound middles like DE LA RAMA together.
 */
function splitGivenAndMiddle(head: string[]): { firstName: string; middleName: string } {
	if (head.length === 0) return { firstName: "", middleName: "" }
	if (head.length === 1) return { firstName: head[0]!, middleName: "" }

	const coreIdx = head.length - 1
	let middleStart = coreIdx

	for (const prefix of COMPOUND_SURNAME_PREFIXES) {
		const start = coreIdx - prefix.length
		if (start < 0) continue
		const matches = prefix.every((token, i) => head[start + i]!.toLowerCase() === token)
		if (matches) {
			middleStart = start
			break
		}
	}

	if (middleStart === coreIdx && coreIdx >= 1) {
		const prev = head[coreIdx - 1]!.toLowerCase()
		if (SURNAME_PARTICLES.has(prev)) {
			middleStart = coreIdx - 1
		}
	}

	const firstName = head.slice(0, middleStart).join(" ")
	const middleName = head.slice(middleStart).join(" ")
	if (!firstName.trim()) {
		return {
			firstName: head.slice(0, -1).join(" "),
			middleName: head[coreIdx]!,
		}
	}
	return { firstName, middleName }
}

/**
 * Parse a free-form OCR full name into first/middle/last.
 * PH convention: multi-word given names stay in firstName; middleName is the
 * maternal surname (may include particles like DE LA); lastName is the paternal surname.
 * Supports `LAST, GIVEN… MIDDLE` and space-separated `GIVEN… MIDDLE LAST`.
 */
export function parseFullNameToLegalParts(fullName: string): LegalNameFromOcr | null {
	const cleaned = sanitizeNamePart(fullName)
	if (!cleaned) return null

	if (cleaned.includes(",")) {
		const [lastRaw, restRaw] = cleaned.split(",", 2)
		const lastName = sanitizeNamePart(lastRaw)
		const rest = sanitizeNamePart(restRaw)
		if (!lastName || !rest) return null
		const restParts = rest.split(/\s+/).filter(Boolean)
		const { firstName, middleName } = splitGivenAndMiddle(restParts)
		return {
			firstName,
			middleName,
			lastName,
			displayName: composeLegalDisplayName({ firstName, middleName, lastName }),
		}
	}

	const parts = cleaned.split(/\s+/).filter(Boolean)
	if (parts.length === 1) {
		return {
			firstName: parts[0]!,
			middleName: "",
			lastName: ".",
			displayName: parts[0]!,
		}
	}
	if (parts.length === 2) {
		return {
			firstName: parts[0]!,
			middleName: "",
			lastName: parts[1]!,
			displayName: composeLegalDisplayName({ firstName: parts[0]!, lastName: parts[1]! }),
		}
	}
	const lastName = parts[parts.length - 1]!
	const { firstName, middleName } = splitGivenAndMiddle(parts.slice(0, -1))
	return {
		firstName,
		middleName,
		lastName,
		displayName: composeLegalDisplayName({ firstName, middleName, lastName }),
	}
}

export function extractLegalNameFromOcr(ocr: Record<string, unknown>): LegalNameFromOcr | null {
	const firstName = sanitizeNamePart(extractFieldFromOcr(ocr, FIRST_NAME_FIELD_KEYS))
	const middleName = sanitizeNamePart(extractFieldFromOcr(ocr, MIDDLE_NAME_FIELD_KEYS)) ?? ""
	const lastName = sanitizeNamePart(extractFieldFromOcr(ocr, LAST_NAME_FIELD_KEYS))
	const fullName = sanitizeNamePart(extractFieldFromOcr(ocr, FULL_NAME_FIELD_KEYS))

	/**
	 * Prefer HyperVerge OCR fullName as platform display name.
	 * Split parts are still derived for seals / NOT NULL lastName constraints.
	 */
	if (fullName) {
		const fromFullName = parseFullNameToLegalParts(fullName)
		if (fromFullName) {
			return { ...fromFullName, displayName: fullName }
		}
		return {
			firstName: fullName,
			middleName: "",
			lastName: ".",
			displayName: fullName,
		}
	}

	if (firstName && lastName) {
		return {
			firstName,
			middleName,
			lastName,
			displayName: composeLegalDisplayName({ firstName, middleName, lastName }),
		}
	}

	// Structured first-only is not enough for platform lastName NOT NULL constraints.
	if (firstName && !lastName) {
		return {
			firstName,
			middleName,
			lastName: ".",
			displayName: composeLegalDisplayName({
				firstName,
				middleName,
				lastName: "",
			}),
		}
	}

	return null
}

/** Parse legal name from Logs API response (module OCR). */
export function extractLegalNameFromLogs(logs: HyperVergeLogsApiResponse): LegalNameFromOcr | null {
	const ocr = pickOcrFieldsFromLogs(logs)
	if (!ocr) return null
	return extractLegalNameFromOcr(ocr)
}

const keyMatches = (value: unknown, needle: string): boolean =>
	typeof value === "string" && value.toLowerCase().includes(needle)

function findOcrFieldsDeep(node: unknown): Record<string, unknown> | null {
	const maxDepth = 8
	const maxNodes = 1200
	let visited = 0

	const walk = (n: unknown, depth: number): Record<string, unknown> | null => {
		if (visited++ > maxNodes || depth > maxDepth) return null

		if (isRecord(n)) {
			for (const [k, v] of Object.entries(n)) {
				const key = k.toLowerCase()
				if (
					key === "fieldsextracted" ||
					key === "fields_extracted" ||
					key === "extractedfields" ||
					key === "ocrfields" ||
					key === "extracted"
				) {
					if (isRecord(v)) return v
				}
				const found = walk(v, depth + 1)
				if (found) return found
			}
		} else if (Array.isArray(n)) {
			for (const item of n) {
				const found = walk(item, depth + 1)
				if (found) return found
			}
		}
		return null
	}

	return walk(node, 0)
}

/** Extract ID OCR fields from HyperVerge Logs API response (link-kyc/results). */
export function pickOcrFieldsFromLogs(
	logs: HyperVergeLogsApiResponse
): Record<string, unknown> | null {
	const result = logs.result
	if (!isRecord(result)) return null

	const results = result.results
	if (!Array.isArray(results)) return findOcrFieldsDeep(result)

	for (const entry of results) {
		if (!isRecord(entry)) continue
		const moduleName = entry.module
		const moduleId = entry.moduleId

		const looksLikeIdValidation =
			keyMatches(moduleName, "id") ||
			keyMatches(moduleName, "ocr") ||
			keyMatches(moduleName, "id card") ||
			keyMatches(moduleName, "document") ||
			keyMatches(moduleName, "license") ||
			keyMatches(moduleName, "passport") ||
			keyMatches(moduleName, "card") ||
			keyMatches(moduleId, "id") ||
			keyMatches(moduleId, "ocr") ||
			keyMatches(moduleId, "document") ||
			keyMatches(moduleId, "license")

		if (!looksLikeIdValidation) continue

		const fields = findOcrFieldsDeep(entry)
		if (fields) return fields
	}

	return findOcrFieldsDeep(results)
}
