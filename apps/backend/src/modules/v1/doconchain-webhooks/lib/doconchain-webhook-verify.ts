import { createHmac, timingSafeEqual } from "node:crypto"

export type DoconchainWebhookSigningMode = "body" | "timestamp_dot_body" | "auto"

export function readHeader(headers: Record<string, unknown>, name: string): string | undefined {
	const lower = name.toLowerCase()
	for (const [k, v] of Object.entries(headers)) {
		if (k.toLowerCase() === lower) {
			if (Array.isArray(v)) return typeof v[0] === "string" ? v[0] : undefined
			return typeof v === "string" ? v : undefined
		}
	}
	return undefined
}

/** DocOnChain does not document its signature header; the configured name is tried first. */
const SIGNATURE_HEADER_FALLBACKS = [
	"x-doconchain-signature",
	"x-webhook-signature",
	"x-signature",
	"x-hub-signature-256",
	"signature",
]

export function readSignatureHeader(
	headers: Record<string, unknown>,
	preferredName?: string
): string | undefined {
	const names = preferredName?.trim()
		? [preferredName.trim(), ...SIGNATURE_HEADER_FALLBACKS]
		: SIGNATURE_HEADER_FALLBACKS
	for (const name of names) {
		const value = readHeader(headers, name)?.trim()
		if (value) return value
	}
	return undefined
}

function safeEquals(expected: string, provided: string): boolean {
	const a = Buffer.from(expected, "utf8")
	const b = Buffer.from(provided, "utf8")
	if (a.length !== b.length) return false
	return timingSafeEqual(a, b)
}

function digestMatches(digest: Buffer, provided: string): boolean {
	const normalized = provided.replace(/^sha256=/i, "").trim()
	return (
		safeEquals(digest.toString("hex"), normalized.toLowerCase()) ||
		safeEquals(digest.toString("base64"), normalized)
	)
}

function hmacDigest(secret: string, message: Buffer | string): Buffer {
	return createHmac("sha256", secret).update(message).digest()
}

/**
 * Verify `X-Doconchain-Signature: sha256=<hex>` (hex or base64 digest).
 *
 * DocOnChain’s public docs do not yet document the signed payload. We support:
 * - `body`: HMAC-SHA256(rawBody)
 * - `timestamp_dot_body`: HMAC-SHA256(`${timestamp}.${rawBody}`) (Stripe-style)
 * - `auto` (default): accept if either matches
 */
export function verifyDoconchainWebhookSignature(args: {
	secret: string
	rawBody: Buffer
	signatureHeader: string
	timestampHeader?: string
	mode?: DoconchainWebhookSigningMode
	/** Reject timestamps older/newer than this many seconds when using timestamp signing. */
	maxSkewSeconds?: number
	nowSeconds?: number
}): boolean {
	const mode = args.mode ?? "auto"
	const maxSkew = args.maxSkewSeconds ?? 300
	const now = args.nowSeconds ?? Math.floor(Date.now() / 1000)

	const candidates: Array<Buffer | string> = []
	if (mode === "body" || mode === "auto") {
		candidates.push(args.rawBody)
	}
	if ((mode === "timestamp_dot_body" || mode === "auto") && args.timestampHeader?.trim()) {
		const ts = Number(args.timestampHeader.trim())
		if (Number.isFinite(ts)) {
			if (Math.abs(now - ts) <= maxSkew) {
				candidates.push(`${Math.trunc(ts)}.${args.rawBody.toString("utf8")}`)
			}
		}
	}

	for (const message of candidates) {
		if (digestMatches(hmacDigest(args.secret, message), args.signatureHeader)) {
			return true
		}
	}
	return false
}

export type DoconchainWebhookProjectPayload = {
	eventId: string
	eventType: string
	apiVersion: string | null
	createdAt: string | null
	projectUuid: string
	projectStatus: string | null
	completedAt: string | null
	validatedAt: string | null
}

export function parseDoconchainWebhookPayload(json: unknown): DoconchainWebhookProjectPayload {
	if (!json || typeof json !== "object") {
		throw new Error("Invalid JSON body")
	}
	const root = json as Record<string, unknown>
	const eventId = typeof root.id === "string" ? root.id.trim() : ""
	const eventType = typeof root.type === "string" ? root.type.trim() : ""
	if (!eventId || !eventType) {
		throw new Error("Missing event id or type")
	}

	const data = root.data
	if (!data || typeof data !== "object") {
		throw new Error("Missing data")
	}
	const project = (data as Record<string, unknown>).project
	if (!project || typeof project !== "object") {
		throw new Error("Missing data.project")
	}
	const p = project as Record<string, unknown>
	const projectUuid = typeof p.uuid === "string" ? p.uuid.trim() : ""
	if (!projectUuid) {
		throw new Error("Missing data.project.uuid")
	}

	return {
		eventId,
		eventType,
		apiVersion: typeof root.api_version === "string" ? root.api_version : null,
		createdAt: typeof root.created_at === "string" ? root.created_at : null,
		projectUuid,
		projectStatus: typeof p.status === "string" ? p.status.trim() : null,
		completedAt: typeof p.completed_at === "string" ? p.completed_at : null,
		validatedAt: typeof p.validated_at === "string" ? p.validated_at : null,
	}
}

/**
 * DocOnChain: sealed PDF is vault-ready when the project is completed, or when `validated_at` is set.
 * That is the only signal we use to fetch the notarized document (once) — not View/Download.
 */
export function shouldFetchNotarizedFromWebhook(parsed: {
	eventType: string
	projectStatus: string | null
	completedAt: string | null
	validatedAt: string | null
}): boolean {
	const type = parsed.eventType.trim().toLowerCase()
	const status = (parsed.projectStatus ?? "").trim().toLowerCase()
	if (type === "project.completed" || status === "completed" || parsed.completedAt?.trim()) {
		return true
	}
	return Boolean(parsed.validatedAt?.trim())
}

export type QuicksignLocalStatus =
	| "draft"
	| "pending_signatures"
	| "partially_signed"
	| "completed"
	| "expired"
	| "cancelled"

/**
 * Map DocOnChain webhook type + project.status onto our QuickSign status.
 * Never demotes an already-completed local row.
 */
export function mapDoconchainEventToQuicksignStatus(args: {
	eventType: string
	projectStatus: string | null
	currentStatus: QuicksignLocalStatus
}): QuicksignLocalStatus | null {
	if (args.currentStatus === "completed" || args.currentStatus === "cancelled") {
		return null
	}
	const type = args.eventType.toLowerCase()
	const remote = (args.projectStatus ?? "").toLowerCase()

	if (type === "project.completed" || remote === "completed") {
		return "completed"
	}
	if (type === "project.signed" || remote === "signed") {
		return "partially_signed"
	}
	// project.validated — keep local signing status; we still store remote status separately
	return null
}
