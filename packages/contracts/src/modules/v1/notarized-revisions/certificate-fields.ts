import { z } from "zod"

/**
 * T-015b: notarial-certificate details a Super Admin may correct in a corrected copy.
 *
 * Tiers (addendum v4 §1.3): 18 editable (signers B1-B5 through the T-015 affiant overrides,
 * plus C4-C15 and E6 here), 12 record-backed that need an explicit confirm (A1, A2, C1-C3, C16,
 * E1-E5, F2) and 11 locked. Locked keys, including every Notarial Book number (`enb.*`), are not
 * in {@link CERTIFICATE_FIELD_SPECS}, so the server refuses them with `FIELD_LOCKED`.
 *
 * Values travel as strings in `overrides.certificate.fields`; the server coerces them when it
 * applies them to the render input. The version lives in the jsonb (`certificate.v`), so there
 * is no migration: a draft without `certificate` is a T-015 draft.
 */

export const CERTIFICATE_OVERRIDES_VERSION = 1 as const

/** Mirrors `NOTARIAL_RENDER_ACTS` in `@repo/qsign-contracts/notarial-render` (pinned by a test). */
export const CERTIFICATE_ACT_TYPES = [
	"JURAT",
	"ACKNOWLEDGMENT",
	"OATH",
	"SIGNATURE_WITNESSING",
	"COPY_CERTIFICATION",
] as const
export const CertificateActTypeSchema = z.enum(CERTIFICATE_ACT_TYPES)
export type CertificateActType = z.infer<typeof CertificateActTypeSchema>

/** Acts a corrected copy may switch between (= `SELECTABLE_NOTARIAL_ACTS`). Never CTC. */
export const SWITCHABLE_ACT_TYPES = [
	"JURAT",
	"ACKNOWLEDGMENT",
	"OATH",
	"SIGNATURE_WITNESSING",
] as const
export type SwitchableActType = (typeof SWITCHABLE_ACT_TYPES)[number]

/** The first certificate layout whose template follows the act (v1-v6 print only the jurat). */
export const ACT_SWITCH_MIN_LAYOUT_VERSION = 7

export const CERTIFICATE_ACT_LABELS: Record<CertificateActType, string> = {
	JURAT: "Jurat",
	ACKNOWLEDGMENT: "Acknowledgment",
	OATH: "Oath / Affirmation",
	SIGNATURE_WITNESSING: "Signature Witnessing",
	COPY_CERTIFICATION: "Certified True Copy",
}

/** `render_input.clauseText` key for an act (same mapping as `clauseOverrideFor`). */
export const CLAUSE_TEXT_KEYS = {
	JURAT: "jurat",
	ACKNOWLEDGMENT: "acknowledgment",
	OATH: "oath",
	SIGNATURE_WITNESSING: "signatureWitnessing",
	COPY_CERTIFICATION: "copyCertification",
} as const satisfies Record<CertificateActType, string>

export const CLAUSE_TOKEN_DATE = "{{date}}"
export const CLAUSE_TOKEN_PAGES = "{{pages}}"
export const CLAUSE_TEXT_MIN = 40
export const CLAUSE_TEXT_MAX = 1500
/** Publish refuses custom wording that would print below this size (pt); save warns below 10. */
export const CLAUSE_MIN_PRINT_SIZE = 9
export const CLAUSE_WARN_PRINT_SIZE = 10

export type CertificateSection = "act" | "notary" | "edst" | "session"
export type CertificateTier = "editable" | "record"
export type CertificateRecord =
	| "enb"
	| "sc"
	| "template"
	| "enp_profile"
	| "session"
	| "edst_receipt"
	| "session_audit"
	| "edst_expectation"

export type CertificateFieldKind =
	| "text"
	| "longText"
	| "date"
	| "freeDate"
	| "email"
	| "datetime"
	| "enum"
	| "amount"
	| "atc"

export type CertificateFieldSpec = {
	/** `edst.stamps.*.amount` / `.dsCode` stand for every `edst.stamps.N.…` key. */
	key: string
	section: CertificateSection
	/** As printed, and as named to parties (names only, never values). */
	label: string
	tier: CertificateTier
	kind: CertificateFieldKind
	max?: number
	min?: number
	required?: boolean
	options?: readonly string[]
	pattern?: RegExp
	/** The official record a record-backed field is compared with. */
	record?: CertificateRecord
	minLayoutVersion?: number
}

const AMOUNT = /^PHP \d{1,7}\.\d{2}$/
const ATC = /^[A-Z]{2}\d{3,4}$/
const ROLL = /^[0-9A-Za-z\-/]+$/

/**
 * Every correctable certificate key, in printed order. Signer rows (B1-B5) stay in the T-015
 * `affiants` overrides. Keyed the same for every act today (the data fields do not change by act).
 */
export const CERTIFICATE_FIELD_SPECS: readonly CertificateFieldSpec[] = [
	{
		key: "actType",
		section: "act",
		label: "Act type",
		tier: "record",
		kind: "enum",
		options: SWITCHABLE_ACT_TYPES,
		record: "enb",
		minLayoutVersion: ACT_SWITCH_MIN_LAYOUT_VERSION,
	},
	{
		key: "clause.text",
		section: "act",
		label: "Notarial wording",
		tier: "record",
		kind: "longText",
		min: CLAUSE_TEXT_MIN,
		max: CLAUSE_TEXT_MAX,
		record: "template",
		minLayoutVersion: ACT_SWITCH_MIN_LAYOUT_VERSION,
	},
	{
		key: "enp.fullName",
		section: "notary",
		label: "ENP name",
		tier: "record",
		kind: "text",
		min: 2,
		max: 80,
		required: true,
		record: "enp_profile",
	},
	{
		key: "enp.rollNumber",
		section: "notary",
		label: "Roll of Attorneys No.",
		tier: "record",
		kind: "text",
		max: 20,
		required: true,
		pattern: ROLL,
		record: "enp_profile",
	},
	{
		key: "enp.commissionNumber",
		section: "notary",
		label: "Notarial Commission No.",
		tier: "record",
		kind: "text",
		max: 30,
		record: "enp_profile",
	},
	{
		key: "enp.commissionValidUntil",
		section: "notary",
		label: "Commission validity",
		tier: "editable",
		kind: "date",
	},
	{
		key: "enp.ptrNumber",
		section: "notary",
		label: "PTR No.",
		tier: "editable",
		kind: "text",
		max: 30,
	},
	{ key: "enp.ptrDate", section: "notary", label: "PTR date", tier: "editable", kind: "date" },
	{
		key: "enp.ptrPlace",
		section: "notary",
		label: "PTR place",
		tier: "editable",
		kind: "text",
		max: 80,
	},
	{
		key: "enp.ibpNumber",
		section: "notary",
		label: "IBP Membership No.",
		tier: "editable",
		kind: "text",
		max: 30,
	},
	{
		key: "enp.ibpDate",
		section: "notary",
		label: "IBP date",
		tier: "editable",
		kind: "freeDate",
		max: 30,
	},
	{
		key: "enp.ibpChapter",
		section: "notary",
		label: "IBP chapter",
		tier: "editable",
		kind: "text",
		max: 80,
	},
	{
		key: "enp.email",
		section: "notary",
		label: "ENP's email address",
		tier: "editable",
		kind: "email",
		max: 120,
	},
	{
		key: "enp.businessAddress",
		section: "notary",
		label: "ENP's business address",
		tier: "editable",
		kind: "text",
		max: 200,
	},
	{
		key: "enp.mcleComplianceNumber",
		section: "notary",
		label: "MCLE Compliance No.",
		tier: "editable",
		kind: "text",
		max: 40,
	},
	{
		key: "enp.mcleComplianceDate",
		section: "notary",
		label: "MCLE date",
		tier: "editable",
		kind: "date",
	},
	{
		key: "enp.ulasCompliance",
		section: "notary",
		label: "ULAS Compliance",
		tier: "editable",
		kind: "text",
		max: 80,
	},
	{
		key: "session.mode",
		section: "notary",
		label: "Mode of notarization",
		tier: "record",
		kind: "enum",
		options: ["REN", "IEN"],
		record: "session",
	},
	{
		key: "edst.status",
		section: "edst",
		label: "eDST status",
		tier: "record",
		kind: "enum",
		options: ["PAID", "NOT_PAID", "EXEMPT"],
		record: "edst_receipt",
	},
	{
		key: "edst.amount",
		section: "edst",
		label: "eDST amount",
		tier: "record",
		kind: "amount",
		pattern: AMOUNT,
		record: "edst_receipt",
	},
	{
		key: "edst.stamps.*.amount",
		section: "edst",
		label: "eDST amount",
		tier: "record",
		kind: "amount",
		pattern: AMOUNT,
		record: "edst_receipt",
	},
	{
		key: "edst.reference",
		section: "edst",
		label: "eDST reference no.",
		tier: "record",
		kind: "text",
		max: 40,
		record: "edst_receipt",
	},
	{
		key: "edst.paidAt",
		section: "edst",
		label: "eDST paid at",
		tier: "record",
		kind: "datetime",
		record: "edst_receipt",
	},
	{
		key: "edst.dsCode",
		section: "edst",
		label: "eDST ATC",
		tier: "record",
		kind: "atc",
		pattern: ATC,
		record: "edst_receipt",
	},
	{
		key: "edst.stamps.*.dsCode",
		section: "edst",
		label: "eDST ATC",
		tier: "record",
		kind: "atc",
		pattern: ATC,
		record: "edst_receipt",
	},
	{
		key: "edst.docType",
		section: "edst",
		label: "Instrument type",
		tier: "editable",
		kind: "text",
		max: 80,
	},
	{
		key: "session.ipLocation",
		section: "session",
		label: "IP geolocation",
		tier: "record",
		kind: "text",
		max: 120,
		record: "session_audit",
	},
]

/** `edst.stamps.N.amount|dsCode`, N in 0–99 with no leading zero (one key per stamp). */
export const CERTIFICATE_STAMP_KEY = /^edst\.stamps\.(0|[1-9]\d?)\.(amount|dsCode)$/
const STAMP_KEY = CERTIFICATE_STAMP_KEY

/** The spec for a key (stamp keys resolve to their `*` spec), or null for an unknown/locked key. */
export function certificateFieldSpec(key: string): CertificateFieldSpec | null {
	const stamp = STAMP_KEY.exec(key)
	const lookup = stamp ? `edst.stamps.*.${stamp[2]}` : key
	return CERTIFICATE_FIELD_SPECS.find(spec => spec.key === lookup) ?? null
}

/** Stamp index of an `edst.stamps.N.…` key, else null. */
export function certificateStampIndex(key: string): number | null {
	const stamp = STAMP_KEY.exec(key)
	return stamp ? Number(stamp[1]) : null
}

/** Label for a key; stamp keys read "eDST amount (stamp 2)" when there are several stamps. */
export function certificateFieldLabel(key: string): string {
	const spec = certificateFieldSpec(key)
	if (!spec) return key
	const stamp = certificateStampIndex(key)
	return stamp === null ? spec.label : `${spec.label} (stamp ${stamp + 1})`
}

/** Sort key: spec order, then stamp index. */
export function certificateFieldOrder(key: string): number {
	const spec = certificateFieldSpec(key)
	if (!spec) return Number.MAX_SAFE_INTEGER
	return CERTIFICATE_FIELD_SPECS.indexOf(spec) * 100 + (certificateStampIndex(key) ?? 0)
}

/**
 * Party-facing names for changed keys (D5): labels only, deduplicated, in printed order.
 * "Certificate details corrected: Act type, Notarial wording, ENP name."
 */
export function certificateFieldNamesForParties(keys: readonly string[]): string[] {
	const names: string[] = []
	for (const key of [...keys].sort((a, b) => certificateFieldOrder(a) - certificateFieldOrder(b))) {
		const spec = certificateFieldSpec(key)
		if (spec && !names.includes(spec.label)) names.push(spec.label)
	}
	return names
}

/** D5 party line, or null when no certificate detail changed. */
export function certificateCorrectedLine(keys: readonly string[]): string | null {
	const names = certificateFieldNamesForParties(keys)
	if (names.length === 0) return null
	const list = names.join(", ")
	return `Certificate details corrected: ${list}${list.endsWith(".") ? "" : "."}`
}

/**
 * Changed certificate keys of a published correction, read from its diff (`diff.certificate`).
 * The one source for the party Email, Messages and History lines (L-7).
 */
export function certificateKeysFromDiff(diff: unknown): string[] {
	const entries = (diff as { certificate?: unknown } | null | undefined)?.certificate
	if (!Array.isArray(entries)) return []
	return entries
		.map(entry => (entry as { key?: unknown } | null)?.key)
		.filter((key): key is string => typeof key === "string")
}

/** {@link certificateCorrectedLine} for a published diff. */
export function certificateCorrectedLineFromDiff(diff: unknown): string | null {
	return certificateCorrectedLine(certificateKeysFromDiff(diff))
}

export const CertificateOverridesSchema = z
	.object({
		v: z.literal(CERTIFICATE_OVERRIDES_VERSION),
		/** Must equal the base snapshot's `render_input.actType` (replay guard). */
		baseActType: CertificateActTypeSchema,
		fields: z.record(z.string(), z.string().max(CLAUSE_TEXT_MAX)).default({}),
		/** The act `clause.text` was written for; must equal the effective act. */
		clauseForAct: CertificateActTypeSchema.optional(),
		/** Record-backed keys the admin confirmed (each must be in `fields`). */
		acknowledged: z.array(z.string()).max(60).default([]),
	})
	.strict()

export type CertificateOverrides = z.infer<typeof CertificateOverridesSchema>
export type CertificateOverridesInput = z.input<typeof CertificateOverridesSchema>

// ------------------------------------------------------------------ validation

export const CERTIFICATE_ERROR_CODES = [
	"FIELD_LOCKED",
	"ACT_TYPE_NOT_ALLOWED",
	"CLAUSE_ACT_MISMATCH",
	"CLAUSE_TOKEN_MISSING",
	"CLAUSE_TOKEN_UNKNOWN",
	"UNSUPPORTED_CHARACTERS",
	"INVALID_VALUE",
] as const
export type CertificateErrorCode = (typeof CERTIFICATE_ERROR_CODES)[number]

export type CertificateFieldIssue = {
	code: CertificateErrorCode
	fieldKey: string
	message: string
}

export type CertificateValidationContext = {
	/** The base version's act (`render_input.actType`). */
	baseActType: CertificateActType
	layoutVersion: number
	/** Stamps on the base snapshot (`edst.stamps.length`, 0 when none). */
	stampCount: number
	notarizedAt: Date | string
	/** Base version values by key; an override equal to its base value is dropped. */
	baseValues: Readonly<Record<string, string>>
	/** For the date window; defaults to now. */
	now?: Date
}

/** Windows-1252 characters outside Latin-1 that Helvetica/Times WinAnsi can encode. */
const CP1252_EXTRA = new Set(
	"\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178"
)

/** Characters the certificate's standard fonts cannot print (WinAnsi), deduplicated. */
export function unprintableCertificateCharacters(value: string): string[] {
	const out: string[] = []
	for (const char of value) {
		const code = char.codePointAt(0) ?? 0
		const ok =
			(code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || CP1252_EXTRA.has(char)
		if (!ok && !out.includes(char)) out.push(char)
	}
	return out
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/

/** Trim, turn line breaks/tabs into spaces and collapse runs of whitespace. */
export function normalizeCertificateValue(value: string): string {
	return value
		.replace(/[\t\r\n]+/g, " ")
		.replace(/\s+/g, " ")
		.trim()
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

function validCalendarDate(value: string): Date | null {
	const match = ISO_DATE.exec(value)
	if (!match) return null
	const date = new Date(`${value}T00:00:00Z`)
	if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null
	return date
}

const TOKEN = /\{\{[^{}]*\}\}/g

/** The `{{…}}` problems in custom wording for `act`, or null when the tokens are fine. */
export function clauseTokenIssue(
	text: string,
	act: CertificateActType
): { code: "CLAUSE_TOKEN_MISSING" | "CLAUSE_TOKEN_UNKNOWN"; message: string } | null {
	const tokens: string[] = text.match(TOKEN) ?? []
	for (const token of tokens) {
		if (token === CLAUSE_TOKEN_DATE) continue
		if (token === CLAUSE_TOKEN_PAGES && act === "ACKNOWLEDGMENT") continue
		return {
			code: "CLAUSE_TOKEN_UNKNOWN",
			message:
				token === CLAUSE_TOKEN_PAGES
					? "{{pages}} can only be used in Acknowledgment wording."
					: `Unknown placeholder ${token}. Use {{date}}${act === "ACKNOWLEDGMENT" ? " or {{pages}}" : ""}.`,
		}
	}
	if (text.replace(TOKEN, "").includes("{{") || text.replace(TOKEN, "").includes("}}")) {
		return { code: "CLAUSE_TOKEN_UNKNOWN", message: "Placeholders must be written as {{date}}." }
	}
	if (!tokens.includes(CLAUSE_TOKEN_DATE)) {
		return {
			code: "CLAUSE_TOKEN_MISSING",
			message: "Include {{date}} where the notarization date should print.",
		}
	}
	return null
}

/** Why an act switch is refused for this base, or null when it is allowed. */
export function actSwitchRefusal(
	baseActType: CertificateActType,
	layoutVersion: number
): string | null {
	if (baseActType === "COPY_CERTIFICATION") {
		return "A Certified True Copy can't be switched to another act."
	}
	if (layoutVersion < ACT_SWITCH_MIN_LAYOUT_VERSION) {
		return "This older certificate layout prints only the jurat wording. Act type can't be switched; only the details can be corrected."
	}
	return null
}

function validateValue(
	key: string,
	spec: CertificateFieldSpec,
	value: string,
	ctx: CertificateValidationContext,
	effectiveAct: CertificateActType
): CertificateFieldIssue | null {
	const issue = (code: CertificateErrorCode, message: string): CertificateFieldIssue => ({
		code,
		fieldKey: key,
		message,
	})
	if (CONTROL.test(value)) return issue("UNSUPPORTED_CHARACTERS", "Remove control characters.")
	const bad = unprintableCertificateCharacters(value)
	if (bad.length > 0) {
		return issue(
			"UNSUPPORTED_CHARACTERS",
			`The certificate can't print ${bad.map(char => `"${char}"`).join(", ")}.`
		)
	}
	if (key === "actType") {
		const refusal = actSwitchRefusal(ctx.baseActType, ctx.layoutVersion)
		if (refusal) return issue("ACT_TYPE_NOT_ALLOWED", refusal)
		if (!(SWITCHABLE_ACT_TYPES as readonly string[]).includes(value)) {
			return issue(
				"ACT_TYPE_NOT_ALLOWED",
				"Choose Jurat, Acknowledgment, Oath / Affirmation or Signature Witnessing."
			)
		}
		return null
	}
	if (key === "clause.text") {
		if (
			ctx.baseActType === "COPY_CERTIFICATION" ||
			ctx.layoutVersion < ACT_SWITCH_MIN_LAYOUT_VERSION
		) {
			return issue(
				"ACT_TYPE_NOT_ALLOWED",
				actSwitchRefusal(ctx.baseActType, ctx.layoutVersion) ?? ""
			)
		}
		// Empty = use the act's standard wording (allowed when the base had custom wording).
		if (value === "") return null
		if (value.length < CLAUSE_TEXT_MIN || value.length > CLAUSE_TEXT_MAX) {
			return issue("INVALID_VALUE", `Use ${CLAUSE_TEXT_MIN}–${CLAUSE_TEXT_MAX} characters.`)
		}
		const token = clauseTokenIssue(value, effectiveAct)
		return token ? issue(token.code, token.message) : null
	}
	if (value === "") {
		return spec.required ? issue("INVALID_VALUE", `${spec.label} is required.`) : null
	}
	if (spec.min !== undefined && value.length < spec.min) {
		return issue("INVALID_VALUE", `Use at least ${spec.min} characters.`)
	}
	if (spec.max !== undefined && value.length > spec.max) {
		return issue("INVALID_VALUE", `Use at most ${spec.max} characters.`)
	}
	if (spec.pattern && !spec.pattern.test(value)) {
		const hint =
			spec.kind === "amount"
				? "Use the form PHP 30.00."
				: spec.kind === "atc"
					? "Use the form DS101 (two capital letters and 3–4 digits)."
					: "Use letters, digits, - or / only."
		return issue("INVALID_VALUE", hint)
	}
	if (spec.options && !spec.options.includes(value)) {
		return issue("INVALID_VALUE", `Choose one of ${spec.options.join(", ")}.`)
	}
	if (spec.kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
		return issue("INVALID_VALUE", "Enter a valid email address.")
	}
	if (spec.kind === "date") {
		const date = validCalendarDate(value)
		if (!date) return issue("INVALID_VALUE", "Use a date in the form YYYY-MM-DD.")
		const now = ctx.now ?? new Date()
		const latest = new Date(
			Date.UTC(now.getUTCFullYear() + 10, now.getUTCMonth(), now.getUTCDate())
		)
		if (date < new Date("1950-01-01T00:00:00Z") || date > latest) {
			return issue("INVALID_VALUE", "Use a date between 1950-01-01 and 10 years from today.")
		}
	}
	if (spec.kind === "datetime") {
		const at = /^\d{4}-\d{2}-\d{2}T/.test(value) ? new Date(value) : null
		if (!at || Number.isNaN(at.getTime()))
			return issue("INVALID_VALUE", "Use a valid date and time.")
		const limit = new Date(new Date(ctx.notarizedAt).getTime() + 24 * 60 * 60 * 1000)
		if (at > limit) {
			return issue("INVALID_VALUE", "The eDST can't be paid more than a day after notarization.")
		}
	}
	const stamp = certificateStampIndex(key)
	if (stamp !== null && stamp >= ctx.stampCount) {
		return issue("FIELD_LOCKED", "This document has no such eDST stamp.")
	}
	return null
}

/**
 * Normalise and validate a certificate override map (shared by the server and the editor).
 *
 * Returns the normalised overrides (values trimmed and collapsed; values equal to the base and
 * acknowledgments of dropped keys removed) and every issue found. The server throws the first
 * issue with its code; the editor shows them inline.
 */
export function validateCertificateFields(
	certificate: CertificateOverrides,
	ctx: CertificateValidationContext
): { normalized: CertificateOverrides; issues: CertificateFieldIssue[] } {
	const issues: CertificateFieldIssue[] = []
	if (certificate.baseActType !== ctx.baseActType) {
		issues.push({
			code: "ACT_TYPE_NOT_ALLOWED",
			fieldKey: "actType",
			message: "This draft was written for a different version. Reload the editor.",
		})
	}
	const fields: Record<string, string> = {}
	// Kept custom wording on an act switch stays in the draft even when it equals the base's:
	// otherwise the switch would fall back to the new act's standard wording.
	const switching =
		typeof certificate.fields.actType === "string" &&
		normalizeCertificateValue(certificate.fields.actType) !== (ctx.baseValues.actType ?? "")
	// Printed order, so the stored draft (and every later apply) is deterministic.
	const entries = Object.entries(certificate.fields).sort(
		([a], [b]) => certificateFieldOrder(a) - certificateFieldOrder(b) || a.localeCompare(b)
	)
	for (const [key, raw] of entries) {
		const spec = certificateFieldSpec(key)
		if (!spec) {
			issues.push({ code: "FIELD_LOCKED", fieldKey: key, message: "This detail can't be changed." })
			continue
		}
		const value = normalizeCertificateValue(raw)
		const keep = switching && key === "clause.text" && value !== ""
		if ((ctx.baseValues[key] ?? "") === value && !keep) continue
		fields[key] = value
	}
	// `edst.amount` mirrors into a single stamp, so it can't be combined with a stamp amount.
	if (
		"edst.amount" in fields &&
		Object.keys(fields).some(key => /^edst\.stamps\.\d+\.amount$/.test(key))
	) {
		issues.push({
			code: "INVALID_VALUE",
			fieldKey: "edst.amount",
			message: "Change the eDST amount or a stamp's amount, not both.",
		})
	}
	const effectiveAct = (fields.actType as CertificateActType | undefined) ?? ctx.baseActType
	for (const [key, value] of Object.entries(fields)) {
		const spec = certificateFieldSpec(key)
		if (!spec) continue
		const issue = validateValue(key, spec, value, ctx, effectiveAct)
		if (issue) issues.push(issue)
	}
	let clauseForAct = certificate.clauseForAct
	if (fields["clause.text"] !== undefined && fields["clause.text"] !== "") {
		if (clauseForAct !== effectiveAct) {
			issues.push({
				code: "CLAUSE_ACT_MISMATCH",
				fieldKey: "clause.text",
				message: `This wording was written for ${
					clauseForAct ? `a ${CERTIFICATE_ACT_LABELS[clauseForAct]}` : "another act"
				}. Review it for a ${CERTIFICATE_ACT_LABELS[effectiveAct]}.`,
			})
		}
	} else {
		clauseForAct = undefined
	}
	const acknowledged: string[] = []
	for (const key of certificate.acknowledged) {
		const spec = certificateFieldSpec(key)
		if (!spec || spec.tier !== "record" || !(key in certificate.fields)) {
			issues.push({
				code: "FIELD_LOCKED",
				fieldKey: key,
				message: "Only changed details that need confirmation can be confirmed.",
			})
			continue
		}
		if (key in fields && !acknowledged.includes(key)) acknowledged.push(key)
	}
	return {
		normalized: {
			v: CERTIFICATE_OVERRIDES_VERSION,
			baseActType: certificate.baseActType,
			fields,
			...(clauseForAct ? { clauseForAct } : {}),
			acknowledged,
		},
		issues,
	}
}

// ------------------------------------------------------------------ editor state

export const CertificateFieldRecordSchema = z.object({
	record: z.enum([
		"enb",
		"sc",
		"template",
		"enp_profile",
		"session",
		"edst_receipt",
		"session_audit",
		"edst_expectation",
	]),
	value: z.string(),
})

export const CertificateEditorFieldSchema = z.object({
	key: z.string(),
	section: z.enum(["act", "signers", "notary", "enb", "edst", "session", "verification"]),
	label: z.string(),
	tier: z.enum(["editable", "record", "locked"]),
	kind: z.string(),
	/** Value on the original sealed copy (root snapshot). */
	original: z.string(),
	/** Value on the version being corrected (Undo target). */
	current: z.string(),
	/** Official records this value is compared with, when record-backed. */
	records: z.array(CertificateFieldRecordSchema).default([]),
	lockedReason: z.string().optional(),
	options: z.array(z.string()).optional(),
	max: z.number().int().optional(),
	required: z.boolean().optional(),
	/** C1/C2 also print on every content page's seal card. */
	sealCardPages: z.number().int().optional(),
})

export const CertificateEditorStateSchema = z.object({
	v: z.literal(CERTIFICATE_OVERRIDES_VERSION),
	baseActType: CertificateActTypeSchema,
	originalActType: CertificateActTypeSchema,
	/** Act on the Notarial Book entry (mapped), or null when the act has no ENB entry. */
	registryActType: CertificateActTypeSchema.nullable(),
	layoutVersion: z.number().int(),
	stampCount: z.number().int(),
	/** The act is synced to the Supreme Court (A1/A2 changes will make its record differ). */
	scSynced: z.boolean(),
	notarialRegistryId: z.string().nullable(),
	fields: z.array(CertificateEditorFieldSchema),
	actOptions: z.object({
		allowed: z.array(CertificateActTypeSchema),
		disabledReason: z.string().nullable(),
	}),
	/** Title and standard wording (date filled) per allowed act, for the switch dialog. */
	clauseTemplatePreview: z.record(
		z.string(),
		z.object({ title: z.string(), text: z.string(), edstExpected: z.boolean() })
	),
	/** Field key -> certificate-page rect (displayed space, top-left origin) for highlight. */
	certificateRegions: z.record(
		z.string(),
		z.object({
			page: z.number().int(),
			x: z.number(),
			y: z.number(),
			width: z.number(),
			height: z.number(),
		})
	),
	/** Printed size (pt) of the current custom wording, when there is any. */
	clauseFit: z.object({ size: z.number(), fits: z.boolean() }).nullable(),
})

export type CertificateEditorField = z.infer<typeof CertificateEditorFieldSchema>
export type CertificateEditorState = z.infer<typeof CertificateEditorStateSchema>

// ------------------------------------------------------------------ diff

export const RevisionCertificateDiffEntrySchema = z.object({
	key: z.string(),
	section: z.enum(["act", "notary", "edst", "session"]),
	label: z.string(),
	tier: z.enum(["editable", "record"]),
	before: z.string(),
	after: z.string(),
	records: z.array(CertificateFieldRecordSchema).optional(),
	acknowledged: z.boolean().optional(),
	sealCardPages: z.number().int().optional(),
})

export type RevisionCertificateDiffEntry = z.infer<typeof RevisionCertificateDiffEntrySchema>
