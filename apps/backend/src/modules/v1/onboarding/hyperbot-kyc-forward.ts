import { Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { and, desc, eq, sql } from "drizzle-orm"

import { auditEvents, hypervergeTransactions } from "@repo/db/schema"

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

/** Spec: 10s request timeout, then up to 3 retries at ~30s, 2min, and 10min. */
export const HYPERBOT_FORWARD_TIMEOUT_MS = 10_000
export const HYPERBOT_FORWARD_RETRY_DELAYS_MS = [30_000, 120_000, 600_000] as const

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
	decisionStatus: "success" | "fail" | "needs_review"
	hypervergeTransactionId: string
	notarioUserId?: string
	notarioKycId?: string
	idType?: string
	faceMatch?: HyperbotFaceMatch
	liveness?: HyperbotLiveness
	declineReasons?: string[]
	reviewReasons?: string[]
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

/** Records that this decision is about to be sent. Returns false when it was already sent. */
export type HyperbotForwardClaim = (
	transactionId: string,
	decisionStatus: HyperbotKycForwardBody["decisionStatus"]
) => Promise<boolean>

export type HyperbotKycForwardDeps = {
	fetch?: typeof fetch
	claim?: HyperbotForwardClaim
	sleep?: (ms: number) => Promise<void>
	loadContext?: (hvTransactionId: string) => Promise<HyperbotForwardContext | null>
	log?: HyperbotForwardLog
	env?: { url?: string | null; secret?: string | null }
}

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

function sleepMs(ms: number): Promise<void> {
	return new Promise(resolve => {
		const timer = setTimeout(resolve, ms)
		timer.unref?.()
	})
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
	context: HyperbotForwardContext | null
): HyperbotKycForwardBody | null {
	if (!isRecord(webhook)) return null
	const transactionId = extractTransactionId(webhook)
	const applicationStatus = extractHypervergeApplicationStatus(webhook)
	if (!transactionId || !applicationStatus) return null
	if (isUndecidedHypervergeStatus(applicationStatus)) return null
	if (context && isLivenessWorkflowKind(workflowKindFromTxnRaw(context.rawResponseJson))) {
		return null
	}

	const sources = [webhook, context?.rawResponseJson, context?.ocrJson, context?.hvResultsJson]
	const decline = new Set<string>()
	const review = new Set<string>()
	for (const source of sources) collectNamedReasons(source, decline, review, 0)

	const decisionStatus = mapHypervergeStatusToDbStatus(applicationStatus)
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
	return body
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

/** Audit rows that record each decision sent to Hyper Bot, keyed by HyperVerge transaction id. */
export const HYPERBOT_FORWARD_CLAIM_EVENT = "hyperbot_kyc_forward_claimed"
export const HYPERBOT_FORWARD_CLAIM_TARGET = "hyperbot_kyc_forward"

/**
 * One forward per decision per HyperVerge transaction, whichever path applied it (webhook, SDK
 * callback, status refresh, reconcile, admin sync).
 *
 * A transaction-scoped advisory lock serializes concurrent claims for the same transaction, so when
 * the SDK callback and a webhook land together, the second claim waits, then sees the first claim's
 * row and returns false. A claim is only written when the decision differs from the last one sent,
 * so repeats are skipped but a later real change (needs_review, then manually_declined) is still
 * sent. The ledger is append-only audit_events rows, so no other writer can overwrite it.
 */
export async function claimHyperbotKycForward(
	transactionId: string,
	decisionStatus: HyperbotKycForwardBody["decisionStatus"]
): Promise<boolean> {
	return db.transaction(async tx => {
		await tx.execute(
			sql`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["hyperbot-kyc-forward", transactionId])}, 0))`
		)
		const [last] = await tx
			.select({ payload: auditEvents.payload })
			.from(auditEvents)
			.where(
				and(
					eq(auditEvents.targetTable, HYPERBOT_FORWARD_CLAIM_TARGET),
					eq(auditEvents.targetId, transactionId),
					eq(auditEvents.eventType, HYPERBOT_FORWARD_CLAIM_EVENT)
				)
			)
			.orderBy(desc(auditEvents.occurredAt))
			.limit(1)
		if (lastClaimedDecision(last?.payload) === decisionStatus) return false
		await tx.insert(auditEvents).values({
			id: randomUUID(),
			actorUserId: null,
			subOrgId: null,
			eventType: HYPERBOT_FORWARD_CLAIM_EVENT,
			targetTable: HYPERBOT_FORWARD_CLAIM_TARGET,
			targetId: transactionId,
			payload: { decisionStatus },
			// Taken after the lock, so claim order matches the order rows are read back in.
			occurredAt: new Date(),
		})
		return true
	})
}

function lastClaimedDecision(payload: unknown): string | null {
	if (!isRecord(payload)) return null
	return typeof payload.decisionStatus === "string" ? payload.decisionStatus : null
}

/** Sends nothing for in-progress or cancelled statuses; never throws. */
export function scheduleHyperbotForwardForDecision(
	webhook: Record<string, unknown>,
	applicationStatus: string | null | undefined
): void {
	if (!applicationStatus || isUndecidedHypervergeStatus(applicationStatus)) return
	scheduleHyperbotKycForward(webhook)
}

function forwardSettings(
	deps: HyperbotKycForwardDeps,
	log: HyperbotForwardLog
): { url: string; secret: string } | null {
	const url = (deps.env?.url ?? env.HYPERBOT_FORWARD_URL)?.trim() ?? ""
	const secret = (deps.env?.secret ?? env.HYPERBOT_WEBHOOK_SECRET)?.trim() ?? ""
	if (!url || !secret) return null
	let parsed: URL
	try {
		parsed = new URL(url)
	} catch {
		log.warn("HYPERBOT_FORWARD_DISABLED reason=invalid_url")
		return null
	}
	if (parsed.protocol !== "https:") {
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

type PostResult =
	| { kind: "ok"; status: number }
	| { kind: "drop"; status: number }
	| { kind: "retry"; status: number | null; error?: string }

async function postOnce(
	url: string,
	secret: string,
	body: HyperbotKycForwardBody,
	fetchImpl: typeof fetch
): Promise<PostResult> {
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
		if (response.status >= 200 && response.status < 300)
			return { kind: "ok", status: response.status }
		if (response.status >= 500) return { kind: "retry", status: response.status }
		return { kind: "drop", status: response.status }
	} catch (error) {
		return { kind: "retry", status: null, error: safeError(error, secret) }
	}
}

/**
 * Sends one decided KYC result to Hyper Bot. Retries stay in this process.
 * A restart can drop a pending retry; Hyper Bot's queue sweep is the backup.
 */
export async function deliverHyperbotKycForward(
	webhook: unknown,
	deps: HyperbotKycForwardDeps = {}
): Promise<void> {
	const log = deps.log ?? defaultLog()
	const settings = forwardSettings(deps, log)
	if (!settings) return

	const preview = isRecord(webhook) ? webhook : null
	const transactionId = preview ? extractTransactionId(preview) : ""
	const applicationStatus = extractHypervergeApplicationStatus(webhook)
	if (!transactionId || !applicationStatus || isUndecidedHypervergeStatus(applicationStatus)) return

	let context: HyperbotForwardContext | null = null
	try {
		const load = deps.loadContext ?? loadHyperbotForwardContext
		context = await load(transactionId)
	} catch (error) {
		log.warn(
			redactHyperbotSecret(
				`HYPERBOT_FORWARD_CONTEXT_UNAVAILABLE transactionId=${transactionId} error=${safeError(error, settings.secret)}`,
				settings.secret
			)
		)
	}

	const body = buildHyperbotKycForwardBody(webhook, context)
	if (!body) return

	let claimed = false
	try {
		const claim = deps.claim ?? claimHyperbotKycForward
		claimed = await claim(body.transactionId, body.decisionStatus)
	} catch (error) {
		// Without the ledger a send could repeat, so skip it. Hyper Bot's queue sweep is the backup.
		log.error(
			redactHyperbotSecret(
				`HYPERBOT_FORWARD_CLAIM_FAILED transactionId=${body.transactionId} error=${safeError(error, settings.secret)}`,
				settings.secret
			)
		)
		return
	}
	if (!claimed) {
		log.info(
			`HYPERBOT_FORWARD_ALREADY_SENT transactionId=${body.transactionId} decisionStatus=${body.decisionStatus}`
		)
		return
	}

	const fetchImpl = deps.fetch ?? fetch
	const sleep = deps.sleep ?? sleepMs
	const secret = settings.secret
	let lastStatus: number | null = null
	let lastError = ""

	for (let attempt = 0; attempt <= HYPERBOT_FORWARD_RETRY_DELAYS_MS.length; attempt++) {
		const result = await postOnce(settings.url, secret, body, fetchImpl)
		lastStatus = result.status
		if (result.kind === "retry") lastError = result.error ?? ""
		if (result.kind === "ok") {
			log.info(
				`HYPERBOT_FORWARD_OK transactionId=${body.transactionId} applicationStatus=${body.applicationStatus} httpStatus=${result.status}`
			)
			return
		}
		if (result.kind === "drop") {
			const line = `HYPERBOT_FORWARD_${result.status === 401 || result.status === 403 ? "AUTH_FAILED" : "REJECTED"} transactionId=${body.transactionId} httpStatus=${result.status}`
			if (result.status === 401 || result.status === 403) log.error(line)
			else log.warn(line)
			return
		}
		if (attempt === HYPERBOT_FORWARD_RETRY_DELAYS_MS.length) break
		log.warn(
			redactHyperbotSecret(
				`HYPERBOT_FORWARD_RETRY transactionId=${body.transactionId} httpStatus=${result.status ?? "network"} attempt=${attempt + 1}${lastError ? ` error=${lastError}` : ""}`,
				secret
			)
		)
		const delay = HYPERBOT_FORWARD_RETRY_DELAYS_MS[attempt]
		if (delay === undefined) break
		await sleep(delay)
	}

	log.error(
		redactHyperbotSecret(
			`HYPERBOT_FORWARD_GAVE_UP transactionId=${body.transactionId} httpStatus=${lastStatus ?? "network"} attempts=${HYPERBOT_FORWARD_RETRY_DELAYS_MS.length + 1}${lastError ? ` error=${lastError}` : ""}`,
			secret
		)
	)
}

/** Fire-and-forget. Returns before the HTTP call. Never throws. */
export function scheduleHyperbotKycForward(
	webhook: unknown,
	deps: HyperbotKycForwardDeps = {}
): void {
	const log = deps.log ?? defaultLog()
	try {
		void deliverHyperbotKycForward(webhook, deps).catch(error => {
			const secret = (deps.env?.secret ?? env.HYPERBOT_WEBHOOK_SECRET)?.trim()
			log.error(
				redactHyperbotSecret(`HYPERBOT_FORWARD_FAILED error=${safeError(error, secret)}`, secret)
			)
		})
	} catch (error) {
		const secret = (deps.env?.secret ?? env.HYPERBOT_WEBHOOK_SECRET)?.trim()
		log.error(
			redactHyperbotSecret(`HYPERBOT_FORWARD_FAILED error=${safeError(error, secret)}`, secret)
		)
	}
}
