import { Logger } from "@nestjs/common"
import { eq } from "drizzle-orm"

import { hypervergeTransactions } from "@repo/db/schema"

import {
	formatGovernmentIdTypeLabel,
	readHypervergeTransactionDocumentType,
} from "@/services/hyperverge/government-id-type-label"
import { extractIdCountryFromOcr } from "@/services/hyperverge/hyperverge-kyc-ocr"
import { extractWorkflowFlagsFromResults } from "@/services/hyperverge/hyperverge-liveness.service"
import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import {
	isUndecidedHypervergeStatus,
	mapHypervergeStatusToDbStatus,
} from "./hyperverge-status-mapping"
import { extractHypervergeApplicationStatus } from "./lib/extract-hyperverge-application-status"

/** Per-attempt request timeout. Retries are scheduled by the durable outbox (hyperbot-forward-outbox.ts). */
export const HYPERBOT_FORWARD_TIMEOUT_MS = 10_000

const nestLog = new Logger("HyperbotKycForward")

export type HyperbotCheckAction = "pass" | "fail" | "manual_review"

export type HyperbotFaceMatch = {
	match?: "yes" | "no"
	action?: HyperbotCheckAction
}

export type HyperbotLiveness = {
	liveFace?: "yes" | "no"
	action?: HyperbotCheckAction
}

/** Event envelope from HyperVerge, plus Notario ids and non-PII checks when we already have them. */
export type HyperbotKycForwardBody = {
	transactionId: string
	applicationStatus: string
	eventType?: string
	eventTime?: string
	eventId?: string
	eventVersion?: string
	decisionStatus: HyperbotForwardDecision
	hypervergeTransactionId: string
	notarioUserId?: string
	notarioKycId?: string
	idType?: string
	faceMatch?: HyperbotFaceMatch
	liveness?: HyperbotLiveness
	declineReasons?: string[]
	reviewReasons?: string[]
	/** "live" for a decision forwarded as it happens, "backfill" for a historical resend. */
	source?: HyperbotForwardSource
	/** Present (true) only on backfilled results, so Hyper Bot logs them without re-review or alerts. */
	historical?: true
	/** false when HyperVerge sent a result for a transaction the facility has no record of. */
	notarioRecord?: false
	/** HyperVerge's raw fields, copied only for unknown-record results (notarioRecord: false). */
	status?: string
	workflowId?: string
	appId?: string
}

export type HyperbotForwardDecision = "success" | "fail" | "needs_review" | "user_cancelled"
export type HyperbotForwardSource = "live" | "backfill"

/**
 * The decision label sent to Hyper Bot, or null when the status is still in progress.
 * `user_cancelled` (the applicant closed the SDK) is forwarded under its own label.
 */
export function forwardDecisionFor(
	applicationStatus: string | null | undefined
): HyperbotForwardDecision | null {
	if (!applicationStatus) return null
	const normalized = applicationStatus.toLowerCase().trim().replace(/\s+/g, "_")
	if (normalized === "user_cancelled" || normalized === "usercancelled") return "user_cancelled"
	if (isUndecidedHypervergeStatus(applicationStatus)) return null
	return mapHypervergeStatusToDbStatus(applicationStatus)
}

export type HyperbotForwardContext = {
	id: string
	userId: string
	hvTransactionId: string | null
	rawResponseJson: unknown
	ocrJson: unknown
	hvResultsJson: unknown
}

export type HyperbotForwardLog = {
	info: (message: string) => void
	warn: (message: string) => void
	error: (message: string) => void
}

export type HyperbotForwardSettingsInput = { url?: string | null; secret?: string | null }

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value)

const SKIP_KEYS =
	/^(userdetails|fullname|firstname|middlename|lastname|name|address|email|phone|mobile|dob|dateofbirth|birthdate|image|images|selfie|photo|base64|idnumber|documentnumber|passportnumber|url|videourl)$/i

const NAMED_REASON_KEY = /^(decline|failure|review)reasons?$/i
const FACE_MODULE = /face[\s_-]?(match|auth)/i
const LIVENESS_MODULE = /liveness/i
const PERSONAL_NAME = /\b[A-Z][a-z]{2,}\s+[A-Z][a-z]{2,}\b/

let warnedNonHttps = false

/** Test isolation for the once-per-process non-HTTPS warning. */
export function resetHyperbotKycForwardForTests(): void {
	warnedNonHttps = false
}

function defaultLog(): HyperbotForwardLog {
	return {
		info: message => nestLog.log(message),
		warn: message => nestLog.warn(message),
		error: message => nestLog.error(message),
	}
}

export function redactHyperbotSecret(message: string, secret: string | undefined): string {
	let out = message.replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
	const trimmed = secret?.trim()
	if (trimmed && trimmed.length >= 4) out = out.split(trimmed).join("[redacted]")
	return out
}

function safeError(error: unknown, secret: string | undefined): string {
	const message = error instanceof Error ? error.message : String(error)
	return redactHyperbotSecret(message, secret).slice(0, 300)
}

function optionalString(record: Record<string, unknown>, key: string): string | undefined {
	const value = record[key]
	if (typeof value !== "string") return undefined
	const trimmed = value.trim()
	return trimmed.length > 0 ? trimmed : undefined
}

function extractTransactionId(record: Record<string, unknown>): string {
	const id = record.transactionId ?? record.transaction_id ?? record.requestId ?? record.id
	return typeof id === "string" ? id.trim() : ""
}

function safeReason(value: string, freeText: boolean): string | null {
	const trimmed = value.trim()
	if (!trimmed || trimmed.length > 180) return null
	if (/[@]|https?:\/\/|\d{6,}/i.test(trimmed)) return null
	if (freeText && PERSONAL_NAME.test(trimmed)) return null
	return trimmed
}

function pushReasons(target: Set<string>, value: unknown, freeText: boolean): void {
	if (typeof value === "string") {
		const safe = safeReason(value, freeText)
		if (safe) target.add(safe)
		return
	}
	if (!Array.isArray(value)) return
	for (const item of value) pushReasons(target, item, freeText)
}

function yesNo(value: unknown): "yes" | "no" | undefined {
	if (typeof value === "string") {
		const normalized = value.trim().toLowerCase()
		return normalized === "yes" || normalized === "no" ? normalized : undefined
	}
	if (isRecord(value) && "value" in value) return yesNo(value.value)
	return undefined
}

function mapAction(value: unknown): HyperbotCheckAction | undefined {
	if (typeof value !== "string") return undefined
	const normalized = value
		.trim()
		.toLowerCase()
		.replace(/[\s-]+/g, "_")
	if (normalized === "pass" || normalized === "success") return "pass"
	if (
		normalized === "fail" ||
		normalized === "failed" ||
		normalized === "reject" ||
		normalized === "rejected"
	) {
		return "fail"
	}
	if (normalized === "manual_review" || normalized === "needs_review" || normalized === "review") {
		return "manual_review"
	}
	return undefined
}

function moduleKind(moduleId: string | null): "face" | "liveness" | null {
	if (!moduleId) return null
	if (FACE_MODULE.test(moduleId)) return "face"
	if (LIVENESS_MODULE.test(moduleId)) return "liveness"
	return null
}

function preferNegative<T extends string>(
	current: T | undefined,
	next: T | undefined
): T | undefined {
	if (current === "no" || current === "fail") return current
	return next ?? current
}

function mergeFace(
	current: HyperbotFaceMatch | undefined,
	next: HyperbotFaceMatch
): HyperbotFaceMatch {
	return {
		match: preferNegative(current?.match, next.match),
		action: preferNegative(current?.action, next.action),
	}
}

function mergeLiveness(
	current: HyperbotLiveness | undefined,
	next: HyperbotLiveness
): HyperbotLiveness {
	return {
		liveFace: preferNegative(current?.liveFace, next.liveFace),
		action: preferNegative(current?.action, next.action),
	}
}

function definedCheck<T extends Record<string, string | undefined>>(value: T): T | undefined {
	const entries = Object.entries(value).filter(([, item]) => item !== undefined)
	if (entries.length === 0) return undefined
	return Object.fromEntries(entries) as T
}

function scanChecks(sources: unknown[]): {
	faceMatch?: HyperbotFaceMatch
	liveness?: HyperbotLiveness
} {
	let face: HyperbotFaceMatch | undefined
	let liveness: HyperbotLiveness | undefined
	let visited = 0

	const walk = (node: unknown, depth: number, moduleId: string | null) => {
		if (visited++ > 2000 || depth > 10 || node === null || node === undefined) return
		if (Array.isArray(node)) {
			for (const item of node) walk(item, depth + 1, moduleId)
			return
		}
		if (!isRecord(node)) return

		const ownModule =
			typeof node.moduleId === "string"
				? node.moduleId
				: typeof node.module === "string"
					? node.module
					: moduleId
		const kind = moduleKind(ownModule)
		const details = isRecord(node.details) ? node.details : undefined
		const data = isRecord(node.data) ? node.data : undefined
		const match = yesNo(details?.match) ?? yesNo(data?.match)
		const liveFace = yesNo(details?.liveFace) ?? yesNo(data?.liveFace)
		const action = isRecord(node.summary) ? mapAction(node.summary.action) : undefined
		const unlabeledFace = !kind && match !== undefined && isRecord(data) && "matchScore" in data

		if (kind === "liveness" && (liveFace || action)) {
			liveness = mergeLiveness(liveness, {
				...(liveFace ? { liveFace } : {}),
				...(action ? { action } : {}),
			})
		}
		if ((kind === "face" || unlabeledFace) && (match || action)) {
			face = mergeFace(face, {
				...(match ? { match } : {}),
				...(action ? { action } : {}),
			})
		}

		for (const [key, value] of Object.entries(node)) {
			if (SKIP_KEYS.test(key)) continue
			walk(value, depth + 1, ownModule)
		}
	}

	for (const source of sources) walk(source, 0, null)
	return {
		faceMatch: face ? definedCheck(face) : undefined,
		liveness: liveness ? definedCheck(liveness) : undefined,
	}
}

function collectNamedReasons(
	node: unknown,
	decline: Set<string>,
	review: Set<string>,
	depth = 0
): void {
	if (depth > 8 || node === null || node === undefined) return
	if (Array.isArray(node)) {
		for (const item of node) collectNamedReasons(item, decline, review, depth + 1)
		return
	}
	if (!isRecord(node)) return
	for (const [key, value] of Object.entries(node)) {
		if (SKIP_KEYS.test(key)) continue
		const match = NAMED_REASON_KEY.exec(key)
		if (match) {
			const bucket = match[1]?.toLowerCase() === "review" ? review : decline
			pushReasons(bucket, value, false)
			continue
		}
		collectNamedReasons(value, decline, review, depth + 1)
	}
}

function workflowFlags(source: unknown): string[] {
	const found = new Set<string>()
	const add = (node: unknown) => {
		for (const flag of extractWorkflowFlagsFromResults(node)) {
			const safe = safeReason(flag, true)
			if (safe) found.add(safe)
		}
	}
	add(source)
	if (isRecord(source)) add(source.result)
	return [...found]
}

function dedupeReason(raw: unknown): string | null {
	if (!isRecord(raw) || !isRecord(raw.dedupeReview)) return null
	const reason = raw.dedupeReview.reason
	return typeof reason === "string" ? safeReason(reason, false) : null
}

function idTypeFrom(source: unknown): string | undefined {
	const raw = readHypervergeTransactionDocumentType(source)
	if (!raw) return undefined
	let country: string | null = null
	if (isRecord(source)) {
		try {
			country = extractIdCountryFromOcr(source)
		} catch {
			country = null
		}
	}
	const label = formatGovernmentIdTypeLabel(raw, { country })
	if (!label || label.length > 80 || /\d{6,}/.test(label)) return undefined
	return label
}

/**
 * Builds the Hyper Bot body from the webhook envelope and any local KYC row already stored.
 * Returns null for in-progress, cancelled, or liveness checks, and when the envelope has no id.
 * Personal data (names, ID numbers, images, addresses) is not copied.
 */
export function buildHyperbotKycForwardBody(
	webhook: unknown,
	context: HyperbotForwardContext | null,
	opts: { source?: HyperbotForwardSource; notarioRecord?: false } = {}
): HyperbotKycForwardBody | null {
	if (!isRecord(webhook)) return null
	const transactionId = extractTransactionId(webhook)
	const applicationStatus = extractHypervergeApplicationStatus(webhook)
	if (!transactionId || !applicationStatus) return null
	const decisionStatus = forwardDecisionFor(applicationStatus)
	if (!decisionStatus) return null
	if (context && isLivenessWorkflowKind(workflowKindFromTxnRaw(context.rawResponseJson))) {
		return null
	}

	const sources = [webhook, context?.rawResponseJson, context?.ocrJson, context?.hvResultsJson]
	const decline = new Set<string>()
	const review = new Set<string>()
	for (const source of sources) collectNamedReasons(source, decline, review, 0)

	const flags = sources.flatMap(source => workflowFlags(source))
	for (const flag of flags) {
		if (decisionStatus === "fail") decline.add(flag)
		else if (decisionStatus === "needs_review") review.add(flag)
	}
	const reason = dedupeReason(context?.rawResponseJson) ?? dedupeReason(webhook)
	if (reason) {
		if (decisionStatus === "fail") decline.add(reason)
		else review.add(reason)
	}

	const checks = scanChecks(sources)
	let idType: string | undefined
	for (const source of sources) {
		idType = idTypeFrom(source)
		if (idType) break
	}

	const body: HyperbotKycForwardBody = {
		transactionId,
		applicationStatus,
		decisionStatus,
		hypervergeTransactionId: context?.hvTransactionId?.trim() || transactionId,
	}
	const eventType = optionalString(webhook, "eventType")
	const eventTime = optionalString(webhook, "eventTime")
	const eventId = optionalString(webhook, "eventId")
	const eventVersion = optionalString(webhook, "eventVersion")
	if (eventType) body.eventType = eventType
	if (eventTime) body.eventTime = eventTime
	if (eventId) body.eventId = eventId
	if (eventVersion) body.eventVersion = eventVersion
	if (context?.userId) body.notarioUserId = context.userId
	if (context?.id) body.notarioKycId = context.id
	if (idType) body.idType = idType
	if (checks.faceMatch) body.faceMatch = checks.faceMatch
	if (checks.liveness) body.liveness = checks.liveness
	if (decline.size > 0) body.declineReasons = [...decline].slice(0, 8)
	if (review.size > 0) body.reviewReasons = [...review].slice(0, 8)
	const source = opts.source ?? "live"
	body.source = source
	if (source === "backfill") body.historical = true
	if (opts.notarioRecord === false) {
		body.notarioRecord = false
		for (const key of ["status", "workflowId", "appId"] as const) {
			const value = hvRawField(webhook, key)
			if (value) body[key] = value
		}
	}
	return body
}

/** A string field HyperVerge sent, at the top level or one object below it (e.g. metadata). */
function hvRawField(webhook: Record<string, unknown>, key: string): string | undefined {
	const top = optionalString(webhook, key)
	if (top) return top
	for (const value of Object.values(webhook)) {
		if (isRecord(value)) {
			const nested = optionalString(value, key)
			if (nested) return nested
		}
	}
	return undefined
}

export async function loadHyperbotForwardContext(
	hvTransactionId: string
): Promise<HyperbotForwardContext | null> {
	const [txn] = await db
		.select({
			id: hypervergeTransactions.id,
			userId: hypervergeTransactions.userId,
			hvTransactionId: hypervergeTransactions.hvTransactionId,
			rawResponseJson: hypervergeTransactions.rawResponseJson,
			ocrJson: hypervergeTransactions.ocrJson,
			hvResultsJson: hypervergeTransactions.hvResultsJson,
		})
		.from(hypervergeTransactions)
		.where(eq(hypervergeTransactions.hvTransactionId, hvTransactionId))
		.limit(1)
	return txn ?? null
}

/** Pre-outbox claim ledger rows in audit_events (Dec 15-17, 2026). Read only, so old sends are not repeated. */
export const HYPERBOT_FORWARD_CLAIM_EVENT = "hyperbot_kyc_forward_claimed"
export const HYPERBOT_FORWARD_CLAIM_TARGET = "hyperbot_kyc_forward"

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"])

/**
 * URL and bearer secret, or null when forwarding is off or the URL is unsafe. HTTPS is required,
 * except plain HTTP to a loopback host (a local test receiver on the same server).
 */
export function resolveHyperbotForwardSettings(
	input: HyperbotForwardSettingsInput = {},
	log: HyperbotForwardLog = defaultLog()
): { url: string; secret: string } | null {
	const url = (input.url ?? env.HYPERBOT_FORWARD_URL)?.trim() ?? ""
	const secret = (input.secret ?? env.HYPERBOT_WEBHOOK_SECRET)?.trim() ?? ""
	if (!url || !secret) return null
	let parsed: URL
	try {
		parsed = new URL(url)
	} catch {
		log.warn("HYPERBOT_FORWARD_DISABLED reason=invalid_url")
		return null
	}
	const loopbackHttp = parsed.protocol === "http:" && LOOPBACK_HOSTS.has(parsed.hostname)
	if (parsed.protocol !== "https:" && !loopbackHttp) {
		if (!warnedNonHttps) {
			warnedNonHttps = true
			log.warn("HYPERBOT_FORWARD_DISABLED reason=non_https")
		}
		return null
	}
	if (parsed.username || parsed.password) {
		log.warn("HYPERBOT_FORWARD_DISABLED reason=url_credentials")
		return null
	}
	return { url: parsed.toString(), secret }
}

export type HyperbotPostResult = {
	/** ok = 2xx; server = 5xx, timeout or network error; client = any other status (4xx, 3xx). */
	kind: "ok" | "server" | "client"
	status: number | null
	latencyMs: number
	error?: string
}

/** One POST to Hyper Bot. Never throws; the secret never appears in the result. */
export async function postHyperbotForward(
	url: string,
	secret: string,
	body: HyperbotKycForwardBody,
	fetchImpl: typeof fetch = fetch,
	now: () => number = Date.now
): Promise<HyperbotPostResult> {
	const started = now()
	try {
		const response = await fetchImpl(url, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"Authorization": `Bearer ${secret}`,
			},
			body: JSON.stringify(body),
			redirect: "manual",
			signal: AbortSignal.timeout(HYPERBOT_FORWARD_TIMEOUT_MS),
		})
		void response.body?.cancel().catch(() => undefined)
		const latencyMs = now() - started
		if (response.status >= 200 && response.status < 300)
			return { kind: "ok", status: response.status, latencyMs }
		if (response.status >= 500) return { kind: "server", status: response.status, latencyMs }
		return { kind: "client", status: response.status, latencyMs }
	} catch (error) {
		return {
			kind: "server",
			status: null,
			latencyMs: now() - started,
			error: safeError(error, secret),
		}
	}
}

/** Builds the Hyper Bot body for a decision, loading the local KYC row for ids and checks. */
export async function buildHyperbotForwardBodyFor(
	webhook: Record<string, unknown>,
	opts: {
		source?: HyperbotForwardSource
		notarioRecord?: false
		loadContext?: (hvTransactionId: string) => Promise<HyperbotForwardContext | null>
		log?: HyperbotForwardLog
	} = {}
): Promise<HyperbotKycForwardBody | null> {
	const log = opts.log ?? defaultLog()
	const transactionId = extractTransactionId(webhook)
	if (!transactionId) return null
	let context: HyperbotForwardContext | null = null
	if (opts.notarioRecord === false) {
		return buildHyperbotKycForwardBody(webhook, null, { source: opts.source, notarioRecord: false })
	}
	try {
		context = await (opts.loadContext ?? loadHyperbotForwardContext)(transactionId)
	} catch (error) {
		log.warn(
			`HYPERBOT_FORWARD_CONTEXT_UNAVAILABLE transactionId=${transactionId} error=${safeError(error, undefined)}`
		)
	}
	return buildHyperbotKycForwardBody(webhook, context, { source: opts.source })
}

export {
	defaultLog as defaultHyperbotForwardLog,
	extractTransactionId as extractHyperbotTransactionId,
	safeError as safeHyperbotError,
}
