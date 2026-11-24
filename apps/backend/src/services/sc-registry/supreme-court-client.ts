import { Logger } from "@nestjs/common"

import { env } from "@/config/env.config"
import {
	isScCommissionStatusBlocked,
	normalizeScCommissionStatus,
} from "@/modules/v1/auth-profile/lib/enp-commission-validation"

const log = new Logger("SupremeCourtClient")

const SC_FETCH_TIMEOUT_MS = 45_000
/** Guide v1.1 §7: HTTP 429 → exponential backoff. */
const SC_RATE_LIMIT_MAX_RETRIES = 4
const SC_RATE_LIMIT_BASE_DELAY_MS = 1_000

const MODE_IEN = "IEN (In-Person Electronic Notarization)"
const MODE_REN = "REN (Remote Electronic Notarization)"

function scFetchTimeoutSignal(): AbortSignal {
	return AbortSignal.timeout(SC_FETCH_TIMEOUT_MS)
}

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
}

function retryAfterMs(res: Response, attempt: number): number {
	const header = Number.parseInt(res.headers.get("retry-after") ?? "", 10)
	if (Number.isFinite(header) && header > 0) return header * 1000
	return SC_RATE_LIMIT_BASE_DELAY_MS * 2 ** attempt
}

/** `fetch` that retries HTTP 429 with exponential backoff (honours `Retry-After`). */
async function scFetchWithBackoff(url: string, init: () => RequestInit): Promise<Response> {
	for (let attempt = 0; ; attempt++) {
		const res = await fetch(url, { ...init(), signal: scFetchTimeoutSignal() })
		if (res.status !== 429 || attempt >= SC_RATE_LIMIT_MAX_RETRIES) return res
		const delay = retryAfterMs(res, attempt)
		log.warn(`SC rate limited (429) on ${url}; retrying in ${delay}ms`)
		await sleep(delay)
	}
}

export type ScAddress = {
	homeStreet: string
	barangay: string
	cityProvince: string
}

export type ScConsolidatedPayload = {
	notaryFacilityNumber: string
	notaryPublicNumber: string
	rollNumber: string
	metaData: {
		dateNotarized: string
		notarialActType: string
		notarialPageNumber: number
		notarialBookNumber: number
		description: string
		modeOfNotarization: string
		remarks: string
		dateUpdated: string
	}
	listOfPrincipals: Array<{ principalName: string; principalAddress: ScAddress }>
	listOfWitness: Array<{ witnessName: string; witnessAddress: ScAddress }>
}

type TokenCache = { token: string; expiresAtMs: number }

let tokenCache: TokenCache | null = null

/** Clears the in-process Cognito token cache (tests / forced re-auth). */
export function clearSupremeCourtTokenCache(): void {
	tokenCache = null
}

export function supremeCourtIsConfigured(): boolean {
	return Boolean(
		env.SUPREME_COURT_API_URL?.trim() &&
		env.SUPREME_COURT_AUTH_URL?.trim() &&
		env.SUPREME_COURT_CLIENT_ID?.trim() &&
		env.SUPREME_COURT_USERNAME?.trim() &&
		env.SUPREME_COURT_PASSWORD?.trim() &&
		env.SUPREME_COURT_NFN?.trim()
	)
}

/** Classifies the configured `SUPREME_COURT_API_URL` (production vs staging/UAT vs legacy test API). */
export function supremeCourtEnvironment(): "production" | "staging" | "legacy" {
	const base = env.SUPREME_COURT_API_URL?.trim().toLowerCase() ?? ""
	if (base.includes("/staging")) return "staging"
	if (base.includes("judiciary.gov.ph")) return "production"
	return "legacy"
}

export function scNormalizeId(value: string | null | undefined, prefix: string): string {
	const v = value?.trim() ?? ""
	if (!v) return v
	if (v.toUpperCase().startsWith(prefix.toUpperCase())) return v
	return `${prefix}${v}`
}

/**
 * Registry / DB act type → SC `notarialActType` (ENF(P) Guide v1.1).
 * Allowed: acknowledgments | jurats | oaths and affirmations | copy certifications | signature witnessing
 */
export function mapRegistryActTypeToSc(notarialActType: string): string {
	const key = notarialActType.trim().toLowerCase().replace(/\s+/g, "_")
	const map: Record<string, string> = {
		acknowledgment: "acknowledgments",
		acknowledgements: "acknowledgments",
		acknowledgments: "acknowledgments",
		jurat: "jurats",
		jurats: "jurats",
		affidavit: "jurats",
		oath: "oaths and affirmations",
		oath_affirmation: "oaths and affirmations",
		oaths_and_affirmations: "oaths and affirmations",
		affirmation: "oaths and affirmations",
		signature_witnessing: "signature witnessing",
		certification: "copy certifications",
		copy_certification: "copy certifications",
		copy_certifications: "copy certifications",
		deed_of_sale: "acknowledgments",
		special_power_of_attorney: "acknowledgments",
		general_power_of_attorney: "acknowledgments",
		protest: "acknowledgments",
		deposition: "acknowledgments",
		other: "acknowledgments",
	}
	return map[key] ?? "acknowledgments"
}

/** Full ISO 8601 datetime for SC payloads: YYYY-MM-DDTHH:MM:SS.000Z */
export function formatScDate(value: Date | string): string {
	const d = value instanceof Date ? value : new Date(value)
	if (Number.isNaN(d.getTime())) return new Date().toISOString()
	return d.toISOString()
}

/** Session mode → ENF(P) `modeOfNotarization` (IEN / REN). */
export function resolveModeOfNotarization(
	sessionMode?: "remote" | "in_person" | "hybrid" | null
): string {
	if (sessionMode === "in_person") return MODE_IEN
	return MODE_REN
}

const PLACEHOLDER_ADDRESS_VALUES = new Set(["", "n/a", "na", "not specified", "none", "-"])

/** True when every SC address part is present and not a placeholder. */
export function isCompleteScAddress(address: Partial<ScAddress> | null | undefined): boolean {
	if (!address) return false
	return [address.homeStreet, address.barangay, address.cityProvince].every(
		part => !PLACEHOLDER_ADDRESS_VALUES.has(part?.trim().toLowerCase() ?? "")
	)
}

/** Builds an SC address from profile columns, or null when any part is missing. */
export function scAddressFromProfile(row: {
	homeStreet?: string | null
	barangay?: string | null
	cityProvince?: string | null
}): ScAddress | null {
	const address = {
		homeStreet: row.homeStreet?.trim() ?? "",
		barangay: row.barangay?.trim() ?? "",
		cityProvince: row.cityProvince?.trim() ?? "",
	}
	return isCompleteScAddress(address) ? address : null
}

/**
 * Cognito USER_PASSWORD_AUTH → ID Token (ENF(P) Guide).
 * Falls back to AccessToken if IdToken is absent.
 */
export async function getSupremeCourtAccessToken(opts?: { signal?: AbortSignal }): Promise<string> {
	const authUrl = env.SUPREME_COURT_AUTH_URL?.trim()
	const clientId = env.SUPREME_COURT_CLIENT_ID?.trim()
	const username = env.SUPREME_COURT_USERNAME?.trim()
	const password = env.SUPREME_COURT_PASSWORD?.trim()
	if (!authUrl || !clientId || !username || !password) {
		throw new Error("Supreme Court credentials are not configured (SUPREME_COURT_* env vars).")
	}

	const now = Date.now()
	if (tokenCache && now < tokenCache.expiresAtMs - 60_000) {
		return tokenCache.token
	}

	const res = await fetch(authUrl, {
		method: "POST",
		headers: {
			"Content-Type": "application/x-amz-json-1.1",
			"X-Amz-Target": "AWSCognitoIdentityProviderService.InitiateAuth",
		},
		body: JSON.stringify({
			AuthFlow: "USER_PASSWORD_AUTH",
			ClientId: clientId,
			AuthParameters: { USERNAME: username, PASSWORD: password },
		}),
		// A caller with its own deadline (the admin NPN lookup) can stop the auth call too.
		signal: opts?.signal
			? AbortSignal.any([scFetchTimeoutSignal(), opts.signal])
			: scFetchTimeoutSignal(),
	})

	const raw = await res.text()
	let json: Record<string, unknown> = {}
	try {
		json = JSON.parse(raw) as Record<string, unknown>
	} catch {
		throw new Error(`Cognito auth returned non-JSON (${res.status})`)
	}
	if (!res.ok) {
		throw new Error(
			(typeof json.message === "string" && json.message) || `Cognito auth failed (${res.status})`
		)
	}

	const authResult = json.AuthenticationResult as Record<string, unknown> | undefined
	const idToken = typeof authResult?.IdToken === "string" ? authResult.IdToken : ""
	const accessToken = typeof authResult?.AccessToken === "string" ? authResult.AccessToken : ""
	const token = idToken || accessToken
	const expiresIn =
		typeof authResult?.ExpiresIn === "number" && authResult.ExpiresIn > 0
			? authResult.ExpiresIn
			: 3600
	if (!token) {
		throw new Error("Cognito response did not include IdToken or AccessToken")
	}

	tokenCache = { token, expiresAtMs: now + expiresIn * 1000 }
	return token
}

export async function supremeCourtRequest(
	method: "POST" | "GET",
	path: string,
	payload: Record<string, unknown> | undefined,
	token: string
): Promise<Record<string, unknown>> {
	const base = env.SUPREME_COURT_API_URL?.trim()
	if (!base) throw new Error("SUPREME_COURT_API_URL is not set")

	const url = `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`
	const res = await scFetchWithBackoff(url, () => ({
		method,
		headers: {
			"Content-Type": "application/json",
			"Authorization": `Bearer ${token}`,
		},
		body: method === "POST" ? JSON.stringify(payload ?? {}) : undefined,
	}))

	const raw = await res.text()
	let json: Record<string, unknown> = {}
	try {
		json = raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
	} catch {
		if (!res.ok) throw new Error(`SC API ${res.status}: ${raw.slice(0, 400)}`)
		return {}
	}

	if (!res.ok) {
		const msg =
			(typeof json.detail === "string" && json.detail) ||
			(typeof json.message === "string" && json.message) ||
			(typeof json.error === "string" && json.error) ||
			raw.slice(0, 400) ||
			`HTTP ${res.status}`
		throw new Error(`SC API ${res.status} on ${path}: ${msg}`)
	}

	return json
}

export type ScCommissionStatusQuery = {
	token: string
	npn: string
	rn: string
}

/** Query SC `/public-use/cs` and return the normalized commission status. */
export async function queryNotaryCommissionStatus(
	args: ScCommissionStatusQuery
): Promise<{ rawStatus: string; normalizedStatus: string }> {
	const resp = await supremeCourtRequest(
		"POST",
		"/public-use/cs",
		{ npn: args.npn, rn: args.rn },
		args.token
	)
	const rawStatus = String(resp.commissionStatus ?? resp.status ?? "").trim() || "unknown"
	return {
		rawStatus,
		normalizedStatus: normalizeScCommissionStatus(rawStatus),
	}
}

function isHardScCommissionError(message: string): boolean {
	const lower = message.toLowerCase()
	return (
		lower.includes("cognito") ||
		lower.includes("idtoken") ||
		lower.includes("accesstoken") ||
		lower.includes("auth failed") ||
		lower.includes("400") ||
		lower.includes("invalid") ||
		(lower.includes("npn") && lower.includes("rn"))
	)
}

/**
 * Commission check — legacy parity: must be Active; invalid NPN/RN throws; transient errors warn and continue.
 */
export async function checkNotaryCommissionStatus(args: ScCommissionStatusQuery): Promise<void> {
	try {
		const { rawStatus, normalizedStatus } = await queryNotaryCommissionStatus(args)
		if (isScCommissionStatusBlocked(normalizedStatus)) {
			throw new Error(
				`Supreme Court reports commission status: ${rawStatus || "Inactive"}. Notarial acts are not allowed.`
			)
		}
		if (normalizedStatus && normalizedStatus !== "active" && normalizedStatus !== "unknown") {
			log.warn(`SC commission status "${rawStatus}" — continuing sync`)
		}
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e)
		if (isHardScCommissionError(msg)) {
			if (
				msg.toLowerCase().includes("400") ||
				msg.toLowerCase().includes("invalid") ||
				(msg.toLowerCase().includes("npn") && msg.toLowerCase().includes("rn"))
			) {
				throw new Error(
					`${msg.slice(0, 400)} Check ENP roll number (RN-…) and commission number (NPN-…) in your profile and SUPREME_COURT_NFN in server config.`
				)
			}
			throw e
		}
		if (msg.includes("Supreme Court reports commission status")) {
			throw e
		}
		log.warn(`SC commission check skipped: ${msg.slice(0, 240)}`)
	}
}

export async function submitConsolidatedNotarialAct(
	payload: ScConsolidatedPayload,
	token: string
): Promise<{ nrid: string; nrn: string }> {
	let resp: Record<string, unknown>
	try {
		resp = await supremeCourtRequest("POST", "/public-use/consolidated", payload, token)
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e)
		if (/rejected/i.test(msg)) {
			throw new Error(
				`${msg} SC rejects consolidated create when the notary or facility is not active. ` +
					`NPN=${payload.notaryPublicNumber} RN=${payload.rollNumber} NFN=${payload.notaryFacilityNumber}. ` +
					`Confirm SUPREME_COURT_NFN is the facility number issued for the configured SC ${supremeCourtEnvironment()} environment.`
			)
		}
		throw e
	}
	const nrid =
		(typeof resp.notarialRegistryID === "string" && resp.notarialRegistryID) ||
		(typeof resp.nrid === "string" && resp.nrid) ||
		""
	const nrn =
		(typeof resp.notarialRegistryNumber === "string" && resp.notarialRegistryNumber) ||
		(typeof resp.nrn === "string" && resp.nrn) ||
		""
	if (!nrid) {
		throw new Error(
			`SC API did not return notarialRegistryID. Response: ${JSON.stringify(resp).slice(0, 300)}`
		)
	}
	return { nrid, nrn }
}

type PresignFileEntry = {
	fileName?: unknown
	s3Key?: unknown
	uploadUrl?: unknown
	url?: unknown
	presignedUrl?: unknown
}

/**
 * ENF(P) 3-step upload: POST /upload/presign → PUT S3 → POST /upload/confirm.
 * Keys uploads on notarialRegistryNumber (NRN).
 */
export async function uploadNotarialPdfToSupremeCourt(args: {
	token: string
	/** Required — ENF(P) upload endpoints key on NRN. */
	nrn: string
	pdfBytes: Buffer
	fileName: string
	/** Same value as metaData.notarialActType / notarialDocumentType. */
	notarialDocumentType: string
}): Promise<{ fileKeys: string[] }> {
	const safeName = args.fileName.trim().toLowerCase().endsWith(".pdf")
		? args.fileName.trim()
		: `${args.fileName.trim() || "notarized_document"}.pdf`

	const nrn = args.nrn.trim()
	if (!nrn) {
		throw new Error("NRN is required for SC PDF upload")
	}

	const documentType = args.notarialDocumentType.trim() || "acknowledgments"
	const contentType = "application/pdf"

	const psResp = await supremeCourtRequest(
		"POST",
		"/upload/presign",
		{
			notarialRegistryNumber: nrn,
			notarialDocumentType: documentType,
			files: [{ fileName: safeName, contentType }],
		},
		args.token
	)

	const files = Array.isArray(psResp.files) ? (psResp.files as PresignFileEntry[]) : []
	const first = files[0]
	const uploadUrl =
		(typeof first?.uploadUrl === "string" && first.uploadUrl) ||
		(typeof first?.url === "string" && first.url) ||
		(typeof first?.presignedUrl === "string" && first.presignedUrl) ||
		(typeof psResp.uploadUrl === "string" && psResp.uploadUrl) ||
		(typeof psResp.url === "string" && psResp.url) ||
		""
	if (!uploadUrl) {
		throw new Error(
			`SC /upload/presign response missing uploadUrl: ${JSON.stringify(psResp).slice(0, 200)}`
		)
	}

	const s3Key =
		(typeof first?.s3Key === "string" && first.s3Key) ||
		(typeof psResp.s3Key === "string" && psResp.s3Key) ||
		""
	if (!s3Key) {
		throw new Error(
			`SC /upload/presign response missing s3Key: ${JSON.stringify(psResp).slice(0, 200)}`
		)
	}

	const putRes = await scFetchWithBackoff(uploadUrl, () => ({
		method: "PUT",
		headers: { "Content-Type": contentType },
		body: new Uint8Array(args.pdfBytes),
	}))
	if (!putRes.ok) {
		throw new Error(`SC S3 PDF upload failed (${putRes.status})`)
	}

	await supremeCourtRequest(
		"POST",
		"/upload/confirm",
		{
			notarialRegistryNumber: nrn,
			notarialDocumentType: documentType,
			fileKeys: [s3Key],
		},
		args.token
	)

	return { fileKeys: [s3Key] }
}

export type ScEnbUploadResult =
	| { status: "uploaded"; documentId: string; s3Key: string }
	| { status: "already_exists"; detail: string }

/**
 * ENF(P) Guide v1.1 §6: POST /enb/upload → PUT the monthly ENB PDF to the presigned URL.
 * There is no confirm step, and SC returns 409 when the book for that NFN/NPN/year/month exists.
 */
export async function uploadEnbToSupremeCourt(args: {
	token: string
	notaryFacilityNumber: string
	notaryPublicNumber: string
	notarialBookNumber: number
	year: number
	month: number
	pdfBytes: Buffer
}): Promise<ScEnbUploadResult> {
	if (!Number.isInteger(args.notarialBookNumber) || args.notarialBookNumber <= 0) {
		throw new Error(
			`ENB notarialBookNumber must be a positive integer (got ${args.notarialBookNumber})`
		)
	}

	let resp: Record<string, unknown>
	try {
		resp = await supremeCourtRequest(
			"POST",
			"/enb/upload",
			{
				notaryFacilityNumber: args.notaryFacilityNumber,
				notaryPublicNumber: args.notaryPublicNumber,
				notarialBookNumber: args.notarialBookNumber,
				year: args.year,
				month: args.month,
			},
			args.token
		)
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e)
		if (msg.includes("SC API 409")) {
			return {
				status: "already_exists",
				detail: msg.replace(/^SC API 409 on \/enb\/upload:\s*/, ""),
			}
		}
		throw e
	}

	const uploadUrl = typeof resp.uploadUrl === "string" ? resp.uploadUrl : ""
	const s3Key = typeof resp.s3Key === "string" ? resp.s3Key : ""
	const documentId = typeof resp.documentId === "string" ? resp.documentId : ""
	if (!uploadUrl) {
		throw new Error(
			`SC /enb/upload response missing uploadUrl: ${JSON.stringify(resp).slice(0, 200)}`
		)
	}

	const putRes = await scFetchWithBackoff(uploadUrl, () => ({
		method: "PUT",
		headers: { "Content-Type": "application/pdf" },
		body: new Uint8Array(args.pdfBytes),
	}))
	if (!putRes.ok) {
		throw new Error(`SC S3 ENB upload failed (${putRes.status})`)
	}

	return { status: "uploaded", documentId, s3Key }
}
