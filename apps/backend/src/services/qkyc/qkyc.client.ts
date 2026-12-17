import { env } from "@/config/env.config"

/** ID types qkyc has OCR templates for (`id_type_hint`). Anything else is auto-detected. */
export const QKYC_ID_TYPES = [
	{ key: "philsys_philid", label: "Philippine Identification Card (PhilID / ePhilID)" },
	{ key: "lto_drivers_license", label: "LTO Driver's License" },
	{ key: "dfa_passport", label: "Philippine Passport (DFA)" },
	{ key: "umid", label: "UMID" },
	{ key: "prc_id", label: "PRC ID" },
	{ key: "postal_id", label: "Philippine Postal ID" },
	{ key: "sss_id", label: "SSS ID" },
	{ key: "philhealth_id", label: "PhilHealth ID" },
	{ key: "tin_id", label: "TIN ID (BIR)" },
	{ key: "voters_id", label: "Voter's ID (COMELEC)" },
	{ key: "senior_citizen_id", label: "Senior Citizen ID" },
	{ key: "pwd_id", label: "PWD ID" },
	{ key: "nbi_clearance", label: "NBI Clearance" },
] as const

const QKYC_ID_TYPE_KEYS = new Set<string>(QKYC_ID_TYPES.map(t => t.key))

export function normalizeQkycIdTypeHint(value: unknown): string | undefined {
	return typeof value === "string" && QKYC_ID_TYPE_KEYS.has(value) ? value : undefined
}

export function qkycIdTypeLabel(key: string | null | undefined): string | null {
	if (!key) return null
	return QKYC_ID_TYPES.find(t => t.key === key)?.label ?? key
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
