/**
 * DocOnChain `document_stamp` payload for SC electronic notarial seal.
 *
 * Two layouts:
 * - `live` — REN/IEN live QuickSign and meeting sessions (Affidavit with Jurat certificate:
 *   `seal`, `electronic_notary`, `notary_info` with eDST, `signers`).
 * - `presigned` — pre-signed IEN flow. Certificate ENP detail lines match `live`
 *   (commission validity, PTR/IBP/MCLE composites); adds entry-number + email/address aliases.
 */

import { EDST_COUNT_MAX } from "@repo/contracts"

/** `live` = REN/IEN plotting/signing; `presigned` = pre-signed seal application. */
export type DoconchainStampLayout = "live" | "presigned"

/** Doc./Page/Book/Series block on the live notarial seal when ENB data is known. */
export type DoconchainNotarialBookStampFields = {
	docNo?: string | null
	pageNo?: string | null
	bookNo?: string | null
	seriesOf?: string | null
	quanbyUrl?: string | null
}

/** Affiant row on the notarial certificate (jurat: competent evidence of identity). */
export type DoconchainStampSigner = {
	name: string
	email: string
	validIdType?: string | null
	validIdNumber?: string | null
	idDateOfIssuance?: Date | null
	idPlaceOfIssuance?: string | null
}

/** "Electronically notarized" block: when and where the ENP performed the act. */
export type DoconchainElectronicNotaryFields = {
	signedAt: Date
	ipLocation?: string | null
}

/** One BIR eDST stamp's amount + ATC on the notarial certificate. */
export type DoconchainEdstStampUnit = {
	amountPhp: number
	atcCode: string
}

/**
 * BIR eDST block printed on the certificate when stamps are attached.
 * Prefer `stamps` (one amount + ATC per stamp). Legacy callers may pass a single
 * `amountPhp` / `atcCode` pair, which is treated as one stamp.
 */
export type DoconchainEdstStampFields = {
	header: string
	documentType: string
	transactionNo?: string | null
	paidAt?: Date | null
	/** Preferred: one entry per stamp in certificate order. */
	stamps?: readonly DoconchainEdstStampUnit[]
	/** Legacy single stamp when `stamps` is omitted. */
	amountPhp?: number
	atcCode?: string
}

const DEFAULT_PUBLIC_APP_URL = "https://quanbyit.com"
const MANILA_TIME_ZONE = "Asia/Manila"

/** Normalize NPN / roll numbers for public commission-status lookup URLs. */
export function normalizeDoconchainCommissionLookupId(value: string, prefix: "NPN" | "RN"): string {
	return value
		.trim()
		.replace(new RegExp(`^${prefix}-?`, "i"), "")
		.toLowerCase()
}

/**
 * Public URL encoded in DocOnChain `quanby_url` — scanned QR opens ENP commission status.
 */
export function buildDoconchainCommissionStatusUrl(input: {
	publicAppUrl?: string | null
	commissionNo: string
	rollNo: string
}): string {
	const commission = str(input.commissionNo)
	const roll = str(input.rollNo)
	const base = (str(input.publicAppUrl) || DEFAULT_PUBLIC_APP_URL).replace(/\/$/, "")
	const path = `${base}/verify/enp-commission`
	if (!commission || !roll) return path
	const params = new URLSearchParams({
		commission,
		roll,
	})
	return `${path}?${params.toString()}`
}

/** Read `quanby_url` from a serialized `document_stamp` for safe logging (host + path only). */
export function describeDoconchainStampQuanbyUrl(documentStampJson: string): string | null {
	try {
		const parsed = JSON.parse(documentStampJson) as {
			quanby_url?: unknown
			seal?: { quanby_url?: unknown }
			notary_info?: { quanby_url?: unknown }
		}
		const raw = parsed.quanby_url ?? parsed.seal?.quanby_url ?? parsed.notary_info?.quanby_url
		if (typeof raw !== "string" || !raw.trim()) return null
		const url = new URL(raw.trim())
		return `${url.origin}${url.pathname}${url.search}`
	} catch {
		return null
	}
}

const CREATE_PROJECT_NOTARY_KEYS = [
	"type",
	"atty_name",
	"roll_no",
	"roll_no_date",
	"commission_no",
	"commission_no_valid_until",
	"PTR_no",
	"PTR_no_location",
	"PTR_no_date",
	"IBP_no",
	"IBP_no_date",
	"email_address",
	"business_address",
	"MCLE_no_period",
	"MCLE_no",
	"MCLE_no_date_valid",
	"MCLE_no_date_until",
	"ULAS_compliance",
	"mode_of_notarization",
	"doc_no",
	"page_no",
	"book_no",
	"series_of",
	"quanby_url",
	"edst_header",
	"edst_amount_paid",
	"edst_transaction_no",
	"edst_payment_datetime",
	"edst_atc_code",
	"edst_document_type",
] as const

/** Stamp 2..N amount/ATC slots on DocOnChain multi-stamp certificates. */
const CREATE_PROJECT_EDST_EXTRA_KEYS: readonly string[] = Array.from(
	{ length: EDST_COUNT_MAX - 1 },
	(_, i) => [`edst_amount_paid_${i + 2}`, `edst_atc_code_${i + 2}`] as const
).flat()

const CREATE_PROJECT_NOTARY_KEYS_ALL: readonly string[] = [
	...CREATE_PROJECT_NOTARY_KEYS,
	...CREATE_PROJECT_EDST_EXTRA_KEYS,
]

const CREATE_PROJECT_SIGNER_KEYS = [
	"signer_name",
	"valid_id_type",
	"valid_id_number",
	"id_date_of_issuance",
	"id_place_of_issuance",
	"email",
] as const

function stampString(value: unknown): string {
	return typeof value === "string" ? value : ""
}

function pickStampStrings(
	source: Record<string, unknown>,
	keys: readonly string[]
): Record<string, string> {
	const picked: Record<string, string> = {}
	for (const key of keys) {
		picked[key] = stampString(source[key])
	}
	return picked
}

/**
 * Create Project `document_stamp` using only the keys in DocOnChain's notarial template samples.
 * Extra keys (`seal.quanby_url`, root `quanby_url`, `IBP_chapter`, presigned aliases) stay off the wire.
 */
export function toDoconchainCreateProjectStamp(stampJson: string): string {
	try {
		const parsed = JSON.parse(stampJson) as Record<string, unknown>
		const sealIn =
			parsed.seal && typeof parsed.seal === "object" ? (parsed.seal as Record<string, unknown>) : {}
		const notaryIn =
			parsed.notary_info && typeof parsed.notary_info === "object"
				? (parsed.notary_info as Record<string, unknown>)
				: {}
		const notary = pickStampStrings(notaryIn, CREATE_PROJECT_NOTARY_KEYS_ALL)
		notary.type = "notary"
		if (!notary.email_address) notary.email_address = stampString(notaryIn.email)
		if (!notary.business_address) notary.business_address = stampString(notaryIn.address)
		if (!notary.quanby_url) {
			notary.quanby_url = stampString(sealIn.quanby_url) || stampString(parsed.quanby_url)
		}
		if (notary.mode_of_notarization === "REN") {
			notary.mode_of_notarization = "REN (Remote Electronic Notarization)"
		} else if (notary.mode_of_notarization === "IEN") {
			notary.mode_of_notarization = "IEN (In-Person Electronic Notarization)"
		}

		const stamp: Record<string, unknown> = {
			seal: {
				type: "seal",
				enp_name: stampString(sealIn.enp_name),
				enp_role_number: stampString(sealIn.enp_role_number),
			},
			notary_info: notary,
		}

		if (parsed.electronic_notary && typeof parsed.electronic_notary === "object") {
			stamp.electronic_notary = pickStampStrings(
				parsed.electronic_notary as Record<string, unknown>,
				["signed_at", "ip_location", "date_signed"]
			)
		}

		if (Array.isArray(parsed.signers)) {
			stamp.signers = parsed.signers
				.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
				.map(row => ({
					type: "signer",
					...pickStampStrings(row, CREATE_PROJECT_SIGNER_KEYS),
				}))
		}

		if (parsed.description && typeof parsed.description === "object") {
			const mainText = stampString((parsed.description as { main_text?: unknown }).main_text)
			if (mainText) stamp.description = { main_text: mainText }
		}

		if (Array.isArray(parsed.additional_texts)) {
			const texts = parsed.additional_texts.filter(
				(text): text is string => typeof text === "string" && text.trim().length > 0
			)
			if (texts.length > 0) stamp.additional_texts = texts
		}

		const title = stampString(parsed.title)
		if (title) stamp.title = title

		return JSON.stringify(stamp)
	} catch {
		return stampJson
	}
}

export type DoconchainEnpStampRow = {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
	sealDisplayName?: string | null
	email: string
	rollNo: string | null
	rollDate: Date | null
	npnCommissionNo: string | null
	commissionValidUntil: Date | null
	ptrNo: string | null
	ptrLocation: string | null
	ptrDate: Date | null
	ibpNo: string | null
	ibpDate: string | null
	ibpChapter?: string | null
	mcleStatus?: "newly_admitted" | "practicing" | null
	mcleNo: string | null
	mclePeriod: string | null
	mcleDate: Date | null
	ulasCompliance?: string | null
	notaryAddress: string | null
}

export type DoconchainMcleStampFields = {
	MCLE_no: string
	/** Legacy single date key (some DC builds still read this). */
	MCLE_no_date: string
	MCLE_no_period: string
	/** DocOnChain ENTERPRISE_API create-project: compliance date valid from. */
	MCLE_no_date_valid: string
	/** DocOnChain ENTERPRISE_API create-project: compliance valid until / admission (exempt). */
	MCLE_no_date_until: string
}

function str(v: string | null | undefined): string {
	if (v === null || v === undefined) return ""
	return String(v).trim()
}

function toUtcDate(d: Date | null | undefined): Date | null {
	if (!d) return null
	const t = d instanceof Date ? d : new Date(d)
	if (Number.isNaN(t.getTime())) return null
	return t
}

/** DocOnChain sample: `5 June 2018` (stored in profile; not rendered on accepted seal footer). */
export function formatDcRollDate(d: Date | null | undefined): string {
	const t = toUtcDate(d)
	if (!t) return ""
	const months = [
		"January",
		"February",
		"March",
		"April",
		"May",
		"June",
		"July",
		"August",
		"September",
		"October",
		"November",
		"December",
	] as const
	return `${t.getUTCDate()} ${months[t.getUTCMonth()]} ${t.getUTCFullYear()}`
}

/** Certificate MCLE line date: `06 February 2026` (zero-padded day). */
export function formatDcMcleCertificateDate(d: Date | null | undefined): string {
	return formatDcRollDate(d).replace(/^(\d)\s/, "0$1 ")
}

/** Seal footer commission validity: `2025-03-13` (`YYYY-MM-DD`). */
export function formatDcCommissionValidUntil(d: Date | null | undefined): string {
	const t = toUtcDate(d)
	if (!t) return ""
	const year = t.getUTCFullYear()
	const month = String(t.getUTCMonth() + 1).padStart(2, "0")
	const day = String(t.getUTCDate()).padStart(2, "0")
	return `${year}-${month}-${day}`
}

/** Seal footer PTR / MCLE dates: `09/30/2025` (`MM/DD/YYYY`). */
export function formatDcPtrOrMcleDate(d: Date | null | undefined): string {
	const t = toUtcDate(d)
	if (!t) return ""
	const month = String(t.getUTCMonth() + 1).padStart(2, "0")
	const day = String(t.getUTCDate()).padStart(2, "0")
	const year = t.getUTCFullYear()
	return `${month}/${day}/${year}`
}

/** Jurat certificate commission line: `Valid until 31 December 2027`. */
export function formatDcCommissionValidUntilLong(d: Date | null | undefined): string {
	const long = formatDcRollDate(d)
	return long ? `Valid until ${long}` : ""
}

/** Composite certificate line, e.g. `854565 | 15 January 2023 | Cebu City`. */
export function joinDcCertificateParts(...parts: (string | null | undefined)[]): string {
	return parts
		.map(part => str(part))
		.filter(Boolean)
		.join(" | ")
}

type ManilaDateParts = {
	year: number
	month: number
	day: number
	time: string
}

function manilaDateParts(d: Date): ManilaDateParts {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: MANILA_TIME_ZONE,
		year: "numeric",
		month: "numeric",
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hourCycle: "h23",
	}).formatToParts(d)
	const get = (type: Intl.DateTimeFormatPartTypes) =>
		parts.find(part => part.type === type)?.value ?? ""
	return {
		year: Number(get("year")),
		month: Number(get("month")),
		day: Number(get("day")),
		time: `${get("hour")}:${get("minute")}:${get("second")}`,
	}
}

const LONG_MONTHS = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
] as const

const SHORT_MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
] as const

function ordinalDay(day: number): string {
	const mod100 = day % 100
	if (mod100 >= 11 && mod100 <= 13) return `${day}th`
	switch (day % 10) {
		case 1:
			return `${day}st`
		case 2:
			return `${day}nd`
		case 3:
			return `${day}rd`
		default:
			return `${day}th`
	}
}

/** `18 August 2026 / 10:24:15 (UTC+8:00)` (Philippine time); the DocOnChain template prints the label. */
export function formatDcDigitallySignedAt(d: Date): string {
	const p = manilaDateParts(d)
	return `${p.day} ${LONG_MONTHS[p.month - 1]} ${p.year} / ${p.time} (UTC+8:00)`
}

export type DoconchainNotarialDateParts = {
	/** `18th` */
	ordinalDay: string
	/** `August` */
	month: string
	/** `2026` */
	year: string
	/** `26` */
	yearShort: string
	/** `18th day of August, 2026` */
	juratDate: string
}

/** Philippine-time pieces used by the three DocOnChain notarial certificate templates. */
export function formatDcNotarialDateParts(d: Date): DoconchainNotarialDateParts {
	const p = manilaDateParts(d)
	const day = ordinalDay(p.day)
	const month = LONG_MONTHS[p.month - 1] ?? ""
	const year = String(p.year)
	return {
		ordinalDay: day,
		month,
		year,
		yearShort: year.slice(-2),
		juratDate: `${day} day of ${month}, ${year}`,
	}
}

/** Jurat clause date: `18th day of August, 2026` (Philippine time). */
export function formatDcJuratDateSigned(d: Date): string {
	return formatDcNotarialDateParts(d).juratDate
}

/** eDST payment timestamp: `18.Aug.2026 10.31` (Philippine time). */
export function formatDcEdstPaidAt(d: Date | null | undefined): string {
	const t = toUtcDate(d)
	if (!t) return ""
	const p = manilaDateParts(t)
	const [hh, mm] = p.time.split(":")
	return `${String(p.day).padStart(2, "0")}.${SHORT_MONTHS[p.month - 1]}.${p.year} ${hh}.${mm}`
}

/** Full mode label printed on the jurat certificate. */
export function formatDcModeOfNotarizationLabel(mode: string): string {
	const normalized = str(mode).toUpperCase()
	if (normalized === "REN") return "REN (Remote Electronic Notarization)"
	if (normalized === "IEN") return "IEN (In-Person Electronic Notarization)"
	return str(mode)
}

/** Pass-through or normalize MCLE compliance note (e.g. `Valid until 12/30/2026`). */
export function formatDcMcleComplianceNote(value: string | null | undefined): string {
	const raw = str(value)
	if (!raw) return ""
	if (/^valid until/i.test(raw)) return raw
	if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
		return `Valid until ${formatDcPtrOrMcleDate(new Date(`${raw}T12:00:00.000Z`))}`
	}
	return raw
}

export function isMcleExemptNote(value: string | null | undefined): boolean {
	return /exempt/i.test(str(value))
}

/** Parses `Valid until MM/DD/YYYY` (or ISO) from MCLE compliance note for `MCLE_no_date_until`. */
export function parseValidUntilFromMcleNote(value: string | null | undefined): string {
	const raw = str(value)
	if (!raw) return ""

	const slash = raw.match(/valid until\s+(\d{1,2}\/\d{1,2}\/\d{4})/i)
	if (slash?.[1]) return slash[1]

	const iso = raw.match(/valid until\s+(\d{4}-\d{2}-\d{2})/i)
	if (iso?.[1]) return formatDcPtrOrMcleDate(new Date(`${iso[1]}T12:00:00.000Z`))

	return ""
}

const MONTH_NAME_TO_INDEX: Record<string, number> = {
	january: 0,
	february: 1,
	march: 2,
	april: 3,
	may: 4,
	june: 5,
	july: 6,
	august: 7,
	september: 8,
	october: 9,
	november: 10,
	december: 11,
}

/** Parse bar admission date from profile exempt wording for compact seal lines. */
export function parseAdmissionDateFromExemptNote(note: string | null | undefined): Date | null {
	const raw = str(note)
	if (!raw) return null

	const iso = raw.match(/\b(\d{4}-\d{2}-\d{2})\b/)
	if (iso?.[1]) {
		const d = new Date(`${iso[1]}T12:00:00.000Z`)
		return Number.isNaN(d.getTime()) ? null : d
	}

	const dmy = raw.match(
		/\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/i
	)
	if (dmy?.[1] && dmy[2] && dmy[3]) {
		const month = MONTH_NAME_TO_INDEX[dmy[2].toLowerCase()]
		if (month !== undefined) {
			return new Date(Date.UTC(Number(dmy[3]), month, Number(dmy[1]), 12, 0, 0))
		}
	}

	const mdy = raw.match(
		/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})\b/i
	)
	if (mdy?.[1] && mdy[2] && mdy[3]) {
		const month = MONTH_NAME_TO_INDEX[mdy[1].toLowerCase()]
		if (month !== undefined) {
			return new Date(Date.UTC(Number(mdy[3]), month, Number(mdy[2]), 12, 0, 0))
		}
	}

	return null
}

/** DocOnChain seal box is fixed-width — keep each segment short to avoid border overflow. */
export function truncateSealField(value: string, maxLength: number): string {
	const raw = str(value)
	if (raw.length <= maxLength) return raw
	if (maxLength <= 1) return raw.slice(0, maxLength)
	return `${raw.slice(0, maxLength - 1)}…`
}

/**
 * MCLE footer: DocOnChain combines `MCLE_no`, `MCLE_no_date_valid`, `MCLE_no_date_until`, and `MCLE_no_period`.
 * Exempt: number `Exempt`, compliance date from profile, until/admission from exempt note, note in `MCLE_no_period`.
 * Compliant: number + valid date + until date + optional period/note.
 */
export function resolveDoconchainMcleStampFields(
	enp: Pick<DoconchainEnpStampRow, "mcleStatus" | "mcleNo" | "mclePeriod" | "mcleDate">
): DoconchainMcleStampFields {
	const validFrom = formatDcPtrOrMcleDate(enp.mcleDate)

	if (enp.mcleStatus === "newly_admitted") {
		return {
			MCLE_no: "Newly Admitted",
			MCLE_no_date: validFrom,
			MCLE_no_date_valid: validFrom,
			MCLE_no_date_until: "",
			MCLE_no_period: "",
		}
	}

	if (enp.mcleStatus === "practicing") {
		return {
			MCLE_no: truncateSealField(str(enp.mcleNo), 16),
			MCLE_no_date: validFrom,
			MCLE_no_date_valid: validFrom,
			MCLE_no_date_until: parseValidUntilFromMcleNote(enp.mclePeriod),
			MCLE_no_period: truncateSealField(formatDcMcleComplianceNote(enp.mclePeriod), 28),
		}
	}

	if (isMcleExemptNote(enp.mclePeriod)) {
		const admission = parseAdmissionDateFromExemptNote(enp.mclePeriod) ?? toUtcDate(enp.mcleDate)
		const until = formatDcPtrOrMcleDate(admission)
		// DocOnChain footer: `{MCLE_no} & {MCLE_no_date_valid} & {MCLE_no_period}` (often also reads
		// `MCLE_no_date_until`). Keep the third segment compact — full exempt prose stays in profile only.
		const note = until ? `Valid until ${until}` : truncateSealField(str(enp.mclePeriod), 28)
		return {
			MCLE_no: "Exempt",
			MCLE_no_date: validFrom || until,
			MCLE_no_date_valid: validFrom,
			MCLE_no_date_until: until,
			MCLE_no_period: note,
		}
	}

	const note = formatDcMcleComplianceNote(enp.mclePeriod)
	const until = parseValidUntilFromMcleNote(enp.mclePeriod)
	return {
		MCLE_no: truncateSealField(str(enp.mcleNo), 16),
		MCLE_no_date: validFrom || until,
		MCLE_no_date_valid: validFrom,
		MCLE_no_date_until: until,
		MCLE_no_period: truncateSealField(note, 28),
	}
}

function stripAttorneyPrefix(value: string): string {
	return value.replace(/^atty\.?\s+/i, "").trim()
}

function titleCaseWord(word: string): string {
	if (!word) return word
	return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}

/** Seal `ENP NAME` — title case, no `ATTY.` prefix. A saved seal name is used as typed. */
export function formatEnpSealName(
	row: Pick<DoconchainEnpStampRow, "prefix" | "firstName" | "lastName" | "suffix"> & {
		sealDisplayName?: string | null
	}
): string {
	const custom = row.sealDisplayName?.trim()
	if (custom) return stripAttorneyPrefix(custom) || "ENP"
	const prefix = str(row.prefix)
	const parts: string[] = []
	if (prefix && !/^atty\.?$/i.test(prefix.replace(/\./g, "").trim())) {
		parts.push(prefix)
	}
	if (row.firstName) parts.push(stripAttorneyPrefix(row.firstName))
	if (row.lastName) parts.push(stripAttorneyPrefix(row.lastName))
	if (row.suffix) parts.push(row.suffix)
	const joined = parts.join(" ").trim() || "ENP"
	return joined.split(/\s+/).map(titleCaseWord).join(" ")
}

export type AppointmentSessionMode = "remote" | "in_person" | "hybrid"

/** `REN` (remote/hybrid) vs `IEN` (in-person). */
export function resolveDoconchainModeOfNotarization(
	sessionMode?: AppointmentSessionMode | null
): "REN" | "IEN" {
	if (sessionMode === "in_person") return "IEN"
	return "REN"
}

function buildLiveNotaryInfo(
	enp: DoconchainEnpStampRow,
	args: {
		sealName: string
		roll: string
		commission: string
		mode: string
		mcle: DoconchainMcleStampFields
		email: string
		businessAddress: string
		notarialBook?: DoconchainNotarialBookStampFields
		publicAppUrl?: string | null
		edst?: DoconchainEdstStampFields | null
	}
) {
	const ibpDate = truncateSealField(str(enp.ibpDate), 32)
	const ibpChapter = truncateSealField(str(enp.ibpChapter), 32)
	const mcleLineDate = enp.mcleStatus
		? formatDcMcleCertificateDate(enp.mcleDate)
		: formatDcRollDate(enp.mcleDate)
	return {
		type: "notary",
		atty_name: args.sealName,
		roll_no: args.roll,
		roll_no_date: formatDcRollDate(enp.rollDate),
		commission_no: args.commission,
		commission_no_valid_until: formatDcCommissionValidUntilLong(enp.commissionValidUntil),
		PTR_no: joinDcCertificateParts(
			enp.ptrNo,
			formatDcRollDate(enp.ptrDate),
			truncateSealField(str(enp.ptrLocation), 24)
		),
		PTR_no_location: truncateSealField(str(enp.ptrLocation), 24),
		PTR_no_date: formatDcPtrOrMcleDate(enp.ptrDate),
		IBP_no: joinDcCertificateParts(enp.ibpNo, ibpDate, ibpChapter),
		IBP_no_date: ibpDate,
		IBP_chapter: ibpChapter,
		email_address: args.email,
		business_address: args.businessAddress,
		MCLE_no_period: truncateSealField(str(enp.mclePeriod), 16),
		MCLE_no: joinDcCertificateParts(args.mcle.MCLE_no, mcleLineDate),
		MCLE_no_date_valid: args.mcle.MCLE_no_date_valid,
		MCLE_no_date_until: args.mcle.MCLE_no_date_until,
		ULAS_compliance: truncateSealField(str(enp.ulasCompliance), 48) || "N/A",
		mode_of_notarization: formatDcModeOfNotarizationLabel(args.mode),
		doc_no: str(args.notarialBook?.docNo),
		page_no: str(args.notarialBook?.pageNo),
		book_no: str(args.notarialBook?.bookNo),
		series_of: str(args.notarialBook?.seriesOf),
		quanby_url:
			str(args.notarialBook?.quanbyUrl) ||
			buildDoconchainCommissionStatusUrl({
				publicAppUrl: args.publicAppUrl,
				commissionNo: args.commission,
				rollNo: args.roll,
			}),
		...(buildEdstNotaryFields(args.edst) ?? EMPTY_EDST_NOTARY_FIELDS),
	}
}

function formatDcEdstAmountPaid(amountPhp: number): string {
	if (!(amountPhp > 0)) return ""
	return `PHP ${amountPhp.toLocaleString("en-US", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	})}`
}

function resolveDoconchainEdstUnits(
	edst: DoconchainEdstStampFields
): DoconchainEdstStampUnit[] {
	const fromArray = (edst.stamps ?? [])
		.filter(
			stamp =>
				typeof stamp.amountPhp === "number" &&
				Number.isFinite(stamp.amountPhp) &&
				stamp.amountPhp > 0 &&
				Boolean(str(stamp.atcCode))
		)
		.slice(0, EDST_COUNT_MAX)
		.map(stamp => ({
			amountPhp: stamp.amountPhp,
			atcCode: str(stamp.atcCode),
		}))
	if (fromArray.length > 0) return fromArray
	const amountPhp = typeof edst.amountPhp === "number" ? edst.amountPhp : 0
	const atcCode = str(edst.atcCode)
	if (amountPhp > 0 && atcCode) return [{ amountPhp, atcCode }]
	return []
}

/** Live jurat template expects every eDST key; blank values when no stamps are attached. */
function emptyEdstNotaryFields(): Record<string, string> {
	const fields: Record<string, string> = {
		edst_header: "",
		edst_amount_paid: "",
		edst_transaction_no: "",
		edst_payment_datetime: "",
		edst_atc_code: "",
		edst_document_type: "",
	}
	for (let i = 2; i <= EDST_COUNT_MAX; i++) {
		fields[`edst_amount_paid_${i}`] = ""
		fields[`edst_atc_code_${i}`] = ""
	}
	return fields
}

const EMPTY_EDST_NOTARY_FIELDS = emptyEdstNotaryFields()

function edstUnitsShareDetails(units: readonly DoconchainEdstStampUnit[]): boolean {
	if (units.length <= 1) return true
	const first = units[0]!
	return units.every(
		unit => unit.amountPhp === first.amountPhp && unit.atcCode === first.atcCode
	)
}

function buildEdstNotaryFields(edst: DoconchainEdstStampFields | null | undefined) {
	if (!edst) return null
	const units = resolveDoconchainEdstUnits(edst)
	if (units.length === 0) return null

	const fields = emptyEdstNotaryFields()
	fields.edst_header = edst.header
	fields.edst_transaction_no = str(edst.transactionNo)
	fields.edst_payment_datetime = formatDcEdstPaidAt(edst.paidAt)
	fields.edst_document_type = truncateSealField(str(edst.documentType), 48)

	// Shared quantity model: one stamp graphic with the total amount (not N amount fields).
	if (units.length > 1 && edstUnitsShareDetails(units)) {
		const total = units.reduce((sum, unit) => sum + unit.amountPhp, 0)
		fields.edst_amount_paid = formatDcEdstAmountPaid(total)
		fields.edst_atc_code = units[0]!.atcCode
		return fields
	}

	for (let i = 0; i < units.length; i++) {
		const unit = units[i]!
		const amountKey = i === 0 ? "edst_amount_paid" : `edst_amount_paid_${i + 1}`
		const atcKey = i === 0 ? "edst_atc_code" : `edst_atc_code_${i + 1}`
		fields[amountKey] = formatDcEdstAmountPaid(unit.amountPhp)
		fields[atcKey] = unit.atcCode
	}
	return fields
}

function buildElectronicNotaryBlock(fields: DoconchainElectronicNotaryFields) {
	return {
		signed_at: formatDcDigitallySignedAt(fields.signedAt),
		ip_location: truncateSealField(str(fields.ipLocation), 56),
		date_signed: formatDcJuratDateSigned(fields.signedAt),
	}
}

const SIGNER_ID_NOT_AVAILABLE = "N/A"

function buildSignerRows(signers: readonly DoconchainStampSigner[]) {
	return signers.map(signer => ({
		type: "signer",
		signer_name: truncateSealField(str(signer.name), 56),
		valid_id_type: truncateSealField(str(signer.validIdType), 40) || SIGNER_ID_NOT_AVAILABLE,
		valid_id_number: truncateSealField(str(signer.validIdNumber), 32) || SIGNER_ID_NOT_AVAILABLE,
		id_date_of_issuance: formatDcPtrOrMcleDate(signer.idDateOfIssuance),
		id_place_of_issuance: truncateSealField(str(signer.idPlaceOfIssuance), 40),
		email: truncateSealField(str(signer.email), 48),
	}))
}

function buildPresignedNotaryInfo(
	enp: DoconchainEnpStampRow,
	args: {
		sealName: string
		roll: string
		commission: string
		mode: string
		mcle: DoconchainMcleStampFields
		email: string
		businessAddress: string
		entryNumber: string
		notarialBook?: DoconchainNotarialBookStampFields
		publicAppUrl?: string | null
		edst?: DoconchainEdstStampFields | null
	}
) {
	// Same printed certificate lines as live; keep presigned-only aliases + ENB entry number.
	const live = buildLiveNotaryInfo(enp, {
		sealName: args.sealName,
		roll: args.roll,
		commission: args.commission,
		mode: args.mode,
		mcle: args.mcle,
		email: args.email,
		businessAddress: args.businessAddress,
		notarialBook: args.notarialBook,
		publicAppUrl: args.publicAppUrl,
		edst: args.edst,
	})
	return {
		...live,
		email: args.email,
		address: args.businessAddress,
		MCLE_no_date: args.mcle.MCLE_no_date,
		entry_number: args.entryNumber,
		notarial_entry_number: args.entryNumber,
	}
}

export type DoconchainDocumentStampOptions = {
	modeOfNotarization?: string
	sessionMode?: AppointmentSessionMode | null
	/** ENB entry number (SC format) — presigned layout only. */
	entryNumber?: string | null
	layout?: DoconchainStampLayout
	notarialBook?: DoconchainNotarialBookStampFields
	/** App origin for `quanby_url` commission-status QR (live and presigned layouts). */
	publicAppUrl?: string | null
	/** Jurat certificate affiants; omitted from the payload when not provided. */
	signers?: readonly DoconchainStampSigner[]
	electronicNotary?: DoconchainElectronicNotaryFields | null
	/** Only when eDST stamps are attached to this instrument. */
	edst?: DoconchainEdstStampFields | null
	/**
	 * Certificate prose for the selected DocOnChain notarial template.
	 * `mainText` is `description.main_text`; extra acknowledgment paragraphs are `additional_texts`.
	 */
	certificate?: {
		mainText: string
		additionalTexts?: readonly string[]
	} | null
	/** Certificate heading (`document_stamp.title`), e.g. `AFFIRMATION OR OATH`. */
	title?: string | null
}

export function buildDoconchainDocumentStampJson(
	enp: DoconchainEnpStampRow,
	options?: DoconchainDocumentStampOptions
): string {
	const sealName = formatEnpSealName(enp)
	const roll = str(enp.rollNo)
	const commission = str(enp.npnCommissionNo)
	const enpRoleNumber = roll || commission
	const mcle = resolveDoconchainMcleStampFields(enp)
	const email = truncateSealField(str(enp.email), 48)
	/** Full address — do not ellipsize; DocOnChain wraps long business addresses on the cert. */
	const businessAddress = str(enp.notaryAddress)

	const explicit = str(options?.modeOfNotarization)
	const mode = explicit || resolveDoconchainModeOfNotarization(options?.sessionMode)
	const entryNumber = truncateSealField(str(options?.entryNumber), 32)
	const layout = options?.layout ?? "presigned"

	const shared = {
		sealName,
		roll,
		commission,
		mode,
		mcle,
		email,
		businessAddress,
	}

	const notaryInfo =
		layout === "live"
			? buildLiveNotaryInfo(enp, {
					...shared,
					notarialBook: options?.notarialBook,
					publicAppUrl: options?.publicAppUrl,
					edst: options?.edst,
				})
			: buildPresignedNotaryInfo(enp, {
					...shared,
					entryNumber,
					notarialBook: options?.notarialBook,
					publicAppUrl: options?.publicAppUrl,
					edst: options?.edst,
				})

	const commissionQrUrl = notaryInfo.quanby_url

	// Live jurat certificate renders blank sections when these blocks are absent.
	const electronicNotary =
		options?.electronicNotary ??
		(layout === "live" ? { signedAt: new Date(), ipLocation: null } : null)
	const signers = options?.signers ?? (layout === "live" ? [] : null)

	const additionalTexts = options?.certificate?.additionalTexts?.filter(text => text.trim()) ?? []
	const title = str(options?.title)
	const stamp = {
		seal: {
			type: "seal",
			enp_name: sealName,
			enp_role_number: enpRoleNumber,
			// Partner field — some DocOnChain builds read commission QR URL from `seal`.
			quanby_url: commissionQrUrl,
		},
		...(electronicNotary
			? { electronic_notary: buildElectronicNotaryBlock(electronicNotary) }
			: {}),
		notary_info: notaryInfo,
		...(signers ? { signers: buildSignerRows(signers) } : {}),
		...(title ? { title } : {}),
		...(options?.certificate?.mainText
			? { description: { main_text: options.certificate.mainText } }
			: {}),
		...(additionalTexts.length ? { additional_texts: additionalTexts } : {}),
		// Partner field (DocOnChain "ENP Commission details" QR) — mirrored at root for DC builds that read either location.
		quanby_url: commissionQrUrl,
	}

	return JSON.stringify(stamp)
}

/** Row shape from `enp_profiles` + `users.email` join for DocOnChain project creation. */
export type EnpDoconchainStampDbRow = {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
	sealDisplayName?: string | null
	email: string
	rollNo: string | null
	rollDate: Date | null
	npnCommissionNo: string | null
	commissionValidUntil: Date | null
	ptrNo: string | null
	ptrLocation: string | null
	ptrDate: Date | null
	ibpNo: string | null
	ibpDate: string | null
	ibpChapter?: string | null
	mcleStatus?: "newly_admitted" | "practicing" | null
	mcleNo: string | null
	mclePeriod: string | null
	mcleDate: Date | null
	ulasCompliance?: string | null
	notaryAddress: string | null
}

export function mapEnpRowToDoconchainStampRow(row: EnpDoconchainStampDbRow): DoconchainEnpStampRow {
	return {
		prefix: row.prefix,
		firstName: row.firstName,
		lastName: row.lastName,
		suffix: row.suffix,
		sealDisplayName: row.sealDisplayName ?? null,
		email: row.email,
		rollNo: row.rollNo,
		rollDate: row.rollDate,
		npnCommissionNo: row.npnCommissionNo,
		commissionValidUntil: row.commissionValidUntil,
		ptrNo: row.ptrNo,
		ptrLocation: row.ptrLocation,
		ptrDate: row.ptrDate,
		ibpNo: row.ibpNo,
		ibpDate: row.ibpDate,
		ibpChapter: row.ibpChapter ?? null,
		mcleStatus: row.mcleStatus ?? null,
		mcleNo: row.mcleNo,
		mclePeriod: row.mclePeriod,
		mcleDate: row.mcleDate,
		ulasCompliance: row.ulasCompliance ?? null,
		notaryAddress: row.notaryAddress,
	}
}

export function buildDoconchainStampJsonFromEnpRow(
	row: EnpDoconchainStampDbRow,
	options?: DoconchainDocumentStampOptions
): string {
	return buildDoconchainDocumentStampJson(mapEnpRowToDoconchainStampRow(row), options)
}
