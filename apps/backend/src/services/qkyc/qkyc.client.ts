import { env } from "@/config/env.config"

/** ID types qkyc has OCR templates for (`id_type_hint`). Anything else is auto-detected. */
export const QKYC_ID_TYPES = [
	{ key: "philsys_philid", label: "Philippine Identification Card (PhilID / ePhilID)", back: true },
	{ key: "lto_drivers_license", label: "LTO Driver's License", back: true },
	{ key: "dfa_passport", label: "Philippine Passport (DFA)", back: false },
	{ key: "foreign_passport", label: "Foreign passport (any country)", back: false },
	{ key: "umid", label: "UMID", back: true },
	{ key: "prc_id", label: "PRC ID", back: true },
	{ key: "postal_id", label: "Philippine Postal ID", back: true },
	{ key: "sss_id", label: "SSS ID", back: true },
	{ key: "philhealth_id", label: "PhilHealth ID", back: true },
	{ key: "tin_id", label: "TIN ID (BIR)", back: true },
	{ key: "voters_id", label: "Voter's ID (COMELEC)", back: true },
	{ key: "senior_citizen_id", label: "Senior Citizen ID", back: true },
	{ key: "pwd_id", label: "PWD ID", back: true },
	{ key: "nbi_clearance", label: "NBI Clearance", back: false },
	{ key: "gsis_ecard", label: "GSIS e-Card", back: true },
	{ key: "ibp_id", label: "IBP ID", back: true },
	{ key: "acr_icr", label: "ACR I-Card", back: true },
	{ key: "ofw_id", label: "OFW ID", back: true },
	{ key: "owwa_id", label: "OWWA ID", back: true },
	{ key: "seamans_book", label: "Seaman's Book", back: false },
	{ key: "police_clearance", label: "Police Clearance", back: false },
	{ key: "government_office_id", label: "Government Office ID", back: true },
] as const

/** Other keys qkyc can report (sc_list keys and draft template ids). */
const QKYC_TYPE_ALIASES: Record<string, string> = {
	ephilid: "Philippine Identification Card (ePhilID)",
	philsys_id: "Philippine Identification Card (PhilID / ePhilID)",
	drivers_license: "LTO Driver's License",
	passport: "Philippine Passport (DFA)",
	philhealth_card: "PhilHealth ID",
	sss_card: "SSS ID",
	barangay_certification: "Barangay Certification",
	dswd_certification: "DSWD Certification",
	ncwdp_certification: "NCWDP Certification",
	voters_certification: "Voter's Certification",
	solo_parent_id: "Solo Parent ID",
	lgu_residency_id: "LGU Residency ID",
}

const QKYC_ID_TYPE_KEYS = new Set<string>(QKYC_ID_TYPES.map(t => t.key))

export function normalizeQkycIdTypeHint(value: unknown): string | undefined {
	return typeof value === "string" && QKYC_ID_TYPE_KEYS.has(value) ? value : undefined
}

export function qkycIdTypeLabel(key: string | null | undefined): string | null {
	if (!key) return null
	return QKYC_ID_TYPES.find(t => t.key === key)?.label ?? QKYC_TYPE_ALIASES[key] ?? key
}

export type QkycDecision = "approved" | "declined" | "review"

export type QkycVerifyResponse = {
	decision_id?: string
	reference?: string | null
	decision: QkycDecision
	reasons?: string[]
	reason_code?: string | null
	next_action?: string | null
	retry_allowed?: boolean
	user_message?: string | null
	expiry_date?: string | null
	ocr?: {
		id_type?: string | null
		fields?: Record<string, unknown>
		mrz_valid?: boolean | null
		tuned?: boolean | null
		n_lines?: number
	} | null
	sc_list?: Record<string, unknown> | null
	face_match?: Record<string, unknown> | null
	liveness?: Record<string, unknown> | null
	[key: string]: unknown
}

export class QkycUnavailableError extends Error {}

export class QkycBadImageError extends Error {}

export type QkycImage = { buffer: Buffer; mime: string; filename: string }

/** POST /verify on the qkyc gateway (HTTPS, shared secret in X-API-Key). Never logs the key. */
export async function qkycVerify(args: {
	idImage: QkycImage
	selfie: QkycImage
	reference: string
	idTypeHint?: string
	idBack?: QkycImage | null
}): Promise<QkycVerifyResponse> {
	const baseUrl = env.QKYC_URL?.replace(/\/+$/, "")
	const apiKey = env.QKYC_API_KEY?.trim()
	if (!baseUrl || !apiKey) throw new QkycUnavailableError("qkyc is not configured")

	const form = new FormData()
	form.append(
		"id_image",
		new Blob([new Uint8Array(args.idImage.buffer)], { type: args.idImage.mime }),
		args.idImage.filename
	)
	form.append(
		"selfie",
		new Blob([new Uint8Array(args.selfie.buffer)], { type: args.selfie.mime }),
		args.selfie.filename
	)
	if (args.idBack) {
		form.append(
			"id_back",
			new Blob([new Uint8Array(args.idBack.buffer)], { type: args.idBack.mime }),
			args.idBack.filename
		)
	}
	form.append("reference", args.reference)
	form.append("session_id", args.reference)
	if (args.idTypeHint) form.append("id_type_hint", args.idTypeHint)

	let res: Response
	try {
		res = await fetch(`${baseUrl}/verify`, {
			method: "POST",
			headers: { "X-API-Key": apiKey },
			body: form,
			signal: AbortSignal.timeout(env.QKYC_TIMEOUT_MS),
		})
	} catch (error) {
		throw new QkycUnavailableError(
			`qkyc request failed: ${error instanceof Error ? error.message : String(error)}`
		)
	}
	const text = await res.text()
	if (res.status === 400) {
		let detail = "The image could not be read."
		try {
			const parsed = JSON.parse(text) as { detail?: unknown }
			if (typeof parsed.detail === "string" && parsed.detail.trim()) detail = parsed.detail.trim()
		} catch {
			/* not JSON */
		}
		throw new QkycBadImageError(detail)
	}
	if (!res.ok) {
		throw new QkycUnavailableError(`qkyc returned HTTP ${res.status}: ${text.slice(0, 200)}`)
	}
	let body: QkycVerifyResponse
	try {
		body = JSON.parse(text) as QkycVerifyResponse
	} catch {
		throw new QkycUnavailableError("qkyc returned a non-JSON response")
	}
	if (body.decision !== "approved" && body.decision !== "declined" && body.decision !== "review") {
		throw new QkycUnavailableError(`qkyc returned an unknown decision: ${String(body.decision)}`)
	}
	return body
}


function qkycBase(): { baseUrl: string; apiKey: string } {
	const baseUrl = env.QKYC_URL?.replace(/\/+$/, "")
	const apiKey = env.QKYC_API_KEY?.trim()
	if (!baseUrl || !apiKey) throw new QkycUnavailableError("qkyc is not configured")
	return { baseUrl, apiKey }
}

export type QkycPrecheckKind = "id_front" | "id_back" | "selfie"

export type QkycPrecheckResponse = {
	kind: QkycPrecheckKind
	ok: boolean
	retake: boolean
	issues: string[]
	warnings: string[]
	messages: string[]
	suggest_phone: boolean
}

/** POST /precheck: capture quality gate for one image. Nothing is stored by qkyc. */
export async function qkycPrecheck(
	image: QkycImage,
	kind: QkycPrecheckKind
): Promise<QkycPrecheckResponse> {
	const { baseUrl, apiKey } = qkycBase()
	const form = new FormData()
	form.append("image", new Blob([new Uint8Array(image.buffer)], { type: image.mime }), image.filename)
	form.append("kind", kind)
	let res: Response
	try {
		res = await fetch(baseUrl + "/precheck", {
			method: "POST",
			headers: { "X-API-Key": apiKey },
			body: form,
			signal: AbortSignal.timeout(30_000),
		})
	} catch (error) {
		throw new QkycUnavailableError(
			"qkyc precheck failed: " + (error instanceof Error ? error.message : String(error))
		)
	}
	const text = await res.text()
	if (res.status === 400) throw new QkycBadImageError("The image could not be read.")
	if (!res.ok) throw new QkycUnavailableError("qkyc precheck HTTP " + res.status)
	const body = JSON.parse(text) as Partial<QkycPrecheckResponse>
	return {
		kind,
		ok: body.ok === true,
		retake: body.retake === true,
		issues: Array.isArray(body.issues) ? body.issues : [],
		warnings: Array.isArray(body.warnings) ? body.warnings : [],
		messages: Array.isArray(body.messages) ? body.messages : [],
		suggest_phone: body.suggest_phone === true,
	}
}

export type QkycFeedback = {
	decision_id: string
	reference?: string | null
	final_label: "approved" | "declined"
	previous_label?: "approved" | "declined" | null
	engine_decision?: string | null
	reviewer: { type: "admin" | "hyperq"; id: string }
	reason?: string
	reason_codes?: string[]
	id_type?: string | null
}

/** POST /feedback: stores the reviewer's label as a training example (oversight loop). */
export async function qkycFeedback(body: QkycFeedback): Promise<Record<string, unknown>> {
	const { baseUrl, apiKey } = qkycBase()
	const res = await fetch(baseUrl + "/feedback", {
		method: "POST",
		headers: { "X-API-Key": apiKey, "Content-Type": "application/json" },
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(20_000),
	})
	const text = await res.text()
	if (!res.ok)
		throw new QkycUnavailableError("qkyc feedback HTTP " + res.status + ": " + text.slice(0, 200))
	return JSON.parse(text) as Record<string, unknown>
}

/** GET /oversight/stats: engine approval/decline/review rates and reviewer corrections (counts only). */
export async function qkycOversightStats(days = 7): Promise<Record<string, unknown>> {
	const { baseUrl, apiKey } = qkycBase()
	const res = await fetch(baseUrl + "/oversight/stats?days=" + encodeURIComponent(String(days)), {
		headers: { "X-API-Key": apiKey },
		signal: AbortSignal.timeout(20_000),
	})
	const text = await res.text()
	if (!res.ok) throw new QkycUnavailableError("qkyc stats HTTP " + res.status)
	return JSON.parse(text) as Record<string, unknown>
}
