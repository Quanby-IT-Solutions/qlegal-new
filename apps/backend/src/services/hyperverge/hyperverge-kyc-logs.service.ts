import { Injectable, Logger, Optional } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { env } from "@/config/env.config"
import {
	logsHaveFinalApplicationStatus,
	logsHaveSettledApplicationStatus,
	saveHypervergeResultsSnapshot,
	type HypervergeResultsSlot,
	type HypervergeResultsSnapshotEntry,
} from "@/modules/v1/onboarding/lib/hyperverge-results-snapshot"
import {
	clearHypervergeTxnNotFound,
	loadHypervergeLogsLookupState,
	markHypervergeTxnNotFound,
	rememberHypervergeLinkKycModulesAbsent,
	rememberHypervergeLogsSource,
	type HypervergeLogsLookupState,
	type HypervergeLogsSource,
} from "@/modules/v1/onboarding/lib/hyperverge-txn-not-found"

import { hypervergeResultsApiBase, hypervergeResultsFallbackBase } from "./hyperverge-idv-base"
import { extractIdImagesFromLogs } from "./hyperverge-kyc-artifacts"
import { hypervergeLogsRequestTimeoutMs } from "./hyperverge-kyc-logs-retry"
import {
	acquireHypervergeResultsBudget,
	HYPERVERGE_RESULTS_WINDOW_MS,
	HypervergeResultsRateLimitedError,
	setHypervergeResultsSharedLimiter,
} from "./hyperverge-results-rate-limit"

export interface HyperVergeLogsApiResponse {
	status: string
	result?: Record<string, unknown>
}

const TRANSACTION_NOT_FOUND_RE = /transaction\s*id not found/i

type IdvJsonResult = { ok: boolean; status: number; text: string }

/** Stable code for a Logs API HTTP failure. Never paired with response body text. */
export const HV_LOGS_HTTP = "HV_LOGS_HTTP"
export const HV_LOGS_RATE_LIMIT = "HV_LOGS_RATE_LIMIT"
export const HV_LOGS_NOT_FOUND = "HV_LOGS_NOT_FOUND"

function logsFailureMessage(status: number, code: string, transactionId?: string): string {
	const txn = transactionId ? ` transactionId=${transactionId}` : ""
	return `HyperVerge logs failed status=${status} code=${code}${txn}`
}

/** Both Link KYC and `/v1/output` reported that HyperVerge has no record for this ID. */
export class HypervergeTransactionNotFoundError extends Error {
	readonly transactionId: string
	readonly status: number

	constructor(transactionId: string, status: number, _body?: string) {
		super(logsFailureMessage(status, HV_LOGS_NOT_FOUND, transactionId))
		this.name = "HypervergeTransactionNotFoundError"
		this.transactionId = transactionId
		this.status = status
	}
}

/** HyperVerge Logs API returned HTTP 429 — callers should abort the batch. */
export class HypervergeRateLimitError extends Error {
	readonly status = 429

	constructor(_body?: string, transactionId?: string) {
		super(logsFailureMessage(429, HV_LOGS_RATE_LIMIT, transactionId))
		this.name = "HypervergeRateLimitError"
	}
}

/** Link KYC results can 422 this for IDs it does not hold; those live on `/v1/output`. */
export function isHypervergeTransactionNotFound(status: number, body: string): boolean {
	if (status === 404) return true
	if (!TRANSACTION_NOT_FOUND_RE.test(body)) return false
	return status === 200 || status === 400 || status === 422
}

export function isHypervergeRateLimitStatus(status: number): boolean {
	return status === 429
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

async function postIdvJson(params: {
	primaryUrl: string
	fallbackUrl: string
	appId: string
	appKey: string
	body: unknown
	onPrimaryNetworkError: (error: unknown) => void
}): Promise<IdvJsonResult> {
	const post = (url: string) =>
		fetch(url, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"appId": params.appId,
				"appKey": params.appKey,
			},
			body: JSON.stringify(params.body),
			signal: AbortSignal.timeout(hypervergeLogsRequestTimeoutMs()),
		})

	let response: Response
	try {
		response = await post(params.primaryUrl)
	} catch (error) {
		params.onPrimaryNetworkError(error)
		response = await post(params.fallbackUrl)
	}

	const text = await response.text()
	return { ok: response.ok, status: response.status, text }
}

function warnLogsFailure(
	logger: Logger,
	status: number,
	code: string,
	transactionId: string
): void {
	logger.warn(logsFailureMessage(status, code, transactionId))
}

function logsHttpError(status: number, transactionId: string): Error {
	return new Error(logsFailureMessage(status, HV_LOGS_HTTP, transactionId))
}

function parseLogsResponse(
	res: IdvJsonResult,
	transactionId: string,
	logger: Logger
): HyperVergeLogsApiResponse | null {
	if (isHypervergeRateLimitStatus(res.status)) {
		warnLogsFailure(logger, res.status, HV_LOGS_RATE_LIMIT, transactionId)
		throw new HypervergeRateLimitError(undefined, transactionId)
	}
	if (isHypervergeTransactionNotFound(res.status, res.text)) return null
	if (!res.ok) {
		warnLogsFailure(logger, res.status, HV_LOGS_HTTP, transactionId)
		throw logsHttpError(res.status, transactionId)
	}
	try {
		return JSON.parse(res.text) as HyperVergeLogsApiResponse
	} catch {
		warnLogsFailure(logger, res.status, HV_LOGS_HTTP, transactionId)
		throw logsHttpError(res.status, transactionId)
	}
}

/** Link KYC can 200 with an empty `result`; Web SDK OCR then lives on `/v1/output`. */
export function logsHaveKycPayload(logs: HyperVergeLogsApiResponse | null): boolean {
	if (!logs) return false
	const result = logs.result
	if (!isRecord(result)) return false
	if (Array.isArray(result.results) && result.results.length > 0) return true
	if (Array.isArray(result.details) && result.details.length > 0) return true
	if (isRecord(result.userDetails) && Object.keys(result.userDetails).length > 0) return true
	if (typeof result.applicationStatus === "string" && result.applicationStatus.trim()) return true
	if (typeof result.status === "string" && result.status.trim() && Array.isArray(result.details)) {
		return result.details.length > 0
	}
	return false
}

/** Status-only payloads (e.g. `applicationStatus` alone) lack OCR/module results. */
export function logsHaveDetailedKycPayload(logs: HyperVergeLogsApiResponse | null): boolean {
	if (!logs) return false
	const result = logs.result
	if (!isRecord(result)) return false
	if (Array.isArray(result.results) && result.results.length > 0) return true
	if (Array.isArray(result.details) && result.details.length > 0) return true
	return isRecord(result.userDetails) && Object.keys(result.userDetails).length > 0
}

/** Per-module results (`result.results[]`), e.g. the dedupe module; `/v1/output` never has these. */
export function logsHaveModuleResults(logs: HyperVergeLogsApiResponse | null): boolean {
	const result = logs?.result
	return isRecord(result) && Array.isArray(result.results) && result.results.length > 0
}

const LOGS_CACHE_TTL_MS = 120_000
const LOGS_CACHE_MAX_ENTRIES = 500
const NOT_FOUND_BODY = '{"error":"Transaction id not found"}'
/** Signed image URLs in a stored Results payload stop working some time after the fetch. */
const SNAPSHOT_IMAGE_URL_MAX_AGE_MS = 10 * 60_000

// Module-level: the service is provided separately in several Nest modules.
const logsInFlight = new Map<string, Promise<HyperVergeLogsApiResponse>>()
const logsCache = new Map<string, { logs: HyperVergeLogsApiResponse; at: number }>()

export function resetHypervergeKycLogsCacheForTests(): void {
	logsInFlight.clear()
	logsCache.clear()
}

export type GetKycLogsOptions = {
	/**
	 * Skip the short-lived in-memory cache. A stored snapshot is still served: HyperVerge's Results
	 * payload only changes on a workflow relaunch or a reviewer decision, and the webhook clears it.
	 */
	fresh?: boolean
	/** The caller downloads image URLs from the payload, so a stored snapshot must be recent. */
	needsImageUrls?: boolean
	/**
	 * Ask HyperVerge again when the stored snapshot is still under review. Only the reconcile cron
	 * sets this, on its slow backoff, to catch a reviewer decision whose webhook never arrived.
	 */
	recheckReview?: boolean
	/**
	 * Prefer Link KYC per-module results (dedupe matches live only there), even when `/v1/output`
	 * is the remembered source; falls back to the normal lookup when Link KYC has none.
	 */
	requireModules?: boolean
	/**
	 * With `requireModules`: also store a detailed Link KYC payload as the default snapshot, so
	 * OCR / expiry / artifact reads that follow are served from it without another HyperVerge call.
	 */
	storeAsDefault?: boolean
	/**
	 * Admin Sync: ignore a prior `transaction_not_found` skip and re-query both Results endpoints.
	 * On a successful payload, clears the stale skip markers.
	 */
	retryNotFound?: boolean
}

function hypervergeAuth(): { appId: string; appKey: string } {
	const appId = env.HYPERVERGE_APP_ID?.trim()
	const appKey = env.HYPERVERGE_APP_KEY?.trim()
	if (!appId || !appKey) {
		throw new Error("HyperVerge credentials not configured")
	}
	return { appId, appKey }
}

function cacheLogs(transactionId: string, logs: HyperVergeLogsApiResponse): void {
	logsCache.delete(transactionId)
	logsCache.set(transactionId, { logs, at: Date.now() })
	while (logsCache.size > LOGS_CACHE_MAX_ENTRIES) {
		const oldest = logsCache.keys().next().value
		if (oldest === undefined) break
		logsCache.delete(oldest)
	}
}

function hasIdImageUrls(logs: HyperVergeLogsApiResponse): boolean {
	const images = extractIdImagesFromLogs(logs)
	return Boolean(images.front || images.back)
}

function usableSnapshot(
	entry: HypervergeResultsSnapshotEntry | undefined,
	opts: GetKycLogsOptions
): HyperVergeLogsApiResponse | null {
	if (!entry || !logsHaveSettledApplicationStatus(entry.logs)) return null
	if (opts.recheckReview && !logsHaveFinalApplicationStatus(entry.logs)) return null
	// A settled payload without image URLs will not gain them, so only expiring URLs justify a refetch.
	if (
		opts.needsImageUrls &&
		!(Date.now() - Date.parse(entry.at) < SNAPSHOT_IMAGE_URL_MAX_AGE_MS) &&
		hasIdImageUrls(entry.logs)
	) {
		return null
	}
	return entry.logs
}

@Injectable()
export class HypervergeKycLogsService {
	private readonly logger = new Logger(HypervergeKycLogsService.name)

	constructor(@Optional() rateLimit?: SlidingWindowRateLimitService) {
		if (!rateLimit) return
		setHypervergeResultsSharedLimiter(async limit => {
			try {
				await rateLimit.check("hv:results", {
					limit,
					windowMs: HYPERVERGE_RESULTS_WINDOW_MS,
					message: "HyperVerge Results API budget exhausted",
				})
				return true
			} catch (error) {
				if (error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS") return false
				throw error
			}
		})
	}

	async getKycLogs(
		transactionId: string,
		opts: GetKycLogsOptions = {}
	): Promise<HyperVergeLogsApiResponse> {
		const key = opts.requireModules ? `${transactionId}#modules` : transactionId
		if (!opts.fresh) {
			const cached = logsCache.get(key)
			if (cached && Date.now() - cached.at < LOGS_CACHE_TTL_MS) return cached.logs
		}
		const pending = logsInFlight.get(key)
		if (pending) return pending

		const request = (
			opts.requireModules
				? this.fetchModuleLogs(transactionId, opts)
				: this.fetchKycLogs(transactionId, opts)
		)
			.then(logs => {
				cacheLogs(key, logs)
				return logs
			})
			.finally(() => {
				logsInFlight.delete(key)
			})
		logsInFlight.set(key, request)
		return request
	}

	private async fetchModuleLogs(
		transactionId: string,
		opts: GetKycLogsOptions
	): Promise<HyperVergeLogsApiResponse> {
		const state = await loadHypervergeLogsLookupState(transactionId)
		if (state.skipped && !opts.retryNotFound) {
			throw new HypervergeTransactionNotFoundError(transactionId, 404, NOT_FOUND_BODY)
		}
		const stored = !opts.retryNotFound ? usableSnapshot(state.snapshot?.modules, opts) : null
		if (stored) {
			if (opts.storeAsDefault && logsHaveDetailedKycPayload(stored))
				cacheLogs(transactionId, stored)
			return stored
		}
		if (state.linkKycModulesAbsent && !opts.retryNotFound) {
			return this.fetchKycLogs(transactionId, opts, state)
		}

		const res = await this.postLogsEndpoint("link_kyc", transactionId, hypervergeAuth())
		const logs = parseLogsResponse(res, transactionId, this.logger)
		if (logsHaveModuleResults(logs)) {
			await this.saveSnapshot(transactionId, "modules", logs!, "link_kyc")
			if (opts.storeAsDefault && logsHaveDetailedKycPayload(logs)) {
				await this.saveSnapshot(transactionId, "default", logs!, "link_kyc")
				cacheLogs(transactionId, logs!)
			}
			await this.clearNotFoundSkip(transactionId, opts)
			return logs!
		}
		if (!isHypervergeTransactionNotFound(res.status, res.text)) {
			return this.fetchKycLogs(transactionId, opts, state)
		}
		if (!opts.retryNotFound) {
			await rememberHypervergeLinkKycModulesAbsent(transactionId).catch((error: unknown) => {
				this.logger.warn(
					`Failed to remember Link KYC modules absent transactionId=${transactionId}: ${String(error)}`
				)
			})
		}
		return this.fetchKycLogs(
			transactionId,
			opts,
			opts.retryNotFound ? { ...state, source: null, skipped: false } : { ...state, source: "output" }
		)
	}

	private async fetchKycLogs(
		transactionId: string,
		opts: GetKycLogsOptions,
		preloaded?: HypervergeLogsLookupState
	): Promise<HyperVergeLogsApiResponse> {
		const state = preloaded ?? (await loadHypervergeLogsLookupState(transactionId))
		if (state.skipped && !opts.retryNotFound) {
			throw new HypervergeTransactionNotFoundError(transactionId, 404, NOT_FOUND_BODY)
		}
		const stored = !opts.retryNotFound ? usableSnapshot(state.snapshot?.default, opts) : null
		if (stored) return stored
		const auth = hypervergeAuth()

		// Output carries OCR and summary fields, so it goes first unless Link KYC is already known
		// to answer for this transaction. Dedupe reads Link KYC modules via `requireModules`.
		// Admin Sync (`retryNotFound`) always probes both endpoints so a stale skip can recover.
		const order: HypervergeLogsSource[] = opts.retryNotFound
			? ["output", "link_kyc"]
			: state.source === "output"
				? ["output"]
				: state.source === "link_kyc"
					? ["link_kyc", "output"]
					: ["output", "link_kyc"]

		let partial: { logs: HyperVergeLogsApiResponse; source: HypervergeLogsSource } | null = null
		let outputMissing = false
		let linkMissing = false
		let last: IdvJsonResult | null = null

		for (const source of order) {
			const res = await this.postLogsEndpoint(source, transactionId, auth)
			last = res
			const logs = parseLogsResponse(res, transactionId, this.logger)
			if (logsHaveDetailedKycPayload(logs)) {
				await this.rememberSource(transactionId, state.source, source)
				await this.saveSnapshot(transactionId, "default", logs!, source)
				await this.clearNotFoundSkip(transactionId, opts)
				return logs!
			}
			if (logsHaveKycPayload(logs) && !partial) partial = { logs: logs!, source }
			if (isHypervergeTransactionNotFound(res.status, res.text)) {
				if (source === "output") outputMissing = true
				else linkMissing = true
			}
		}

		if (partial) {
			const partialSource = linkMissing ? "output" : partial.source
			await this.rememberSource(transactionId, state.source, partialSource)
			await this.saveSnapshot(transactionId, "default", partial.logs, partial.source)
			await this.clearNotFoundSkip(transactionId, opts)
			return partial.logs
		}
		if (linkMissing && !opts.retryNotFound) {
			await this.rememberSource(transactionId, state.source, "output")
		}

		if (outputMissing || linkMissing) {
			// Only permanent-mark when both endpoints explicitly said the ID is missing. Empty
			// output + Link KYC 422 is common for Web SDK and can happen during reviewer updates.
			if (outputMissing && linkMissing) {
				await markHypervergeTxnNotFound(transactionId).catch((error: unknown) => {
					this.logger.warn(
						`Failed to persist HyperVerge not-found transactionId=${transactionId}: ${String(error)}`
					)
				})
			}
			throw new HypervergeTransactionNotFoundError(
				transactionId,
				last?.status ?? 404,
				last?.text.trim() || NOT_FOUND_BODY
			)
		}

		const status = last?.status ?? 0
		warnLogsFailure(this.logger, status, HV_LOGS_HTTP, transactionId)
		throw logsHttpError(status, transactionId)
	}

	private async clearNotFoundSkip(transactionId: string, opts: GetKycLogsOptions): Promise<void> {
		if (!opts.retryNotFound) return
		await clearHypervergeTxnNotFound(transactionId).catch((error: unknown) => {
			this.logger.warn(
				`Failed to clear HyperVerge not-found skip transactionId=${transactionId}: ${String(error)}`
			)
		})
	}

	private async postLogsEndpoint(
		source: HypervergeLogsSource,
		transactionId: string,
		auth: { appId: string; appKey: string }
	): Promise<IdvJsonResult> {
		try {
			await acquireHypervergeResultsBudget()
		} catch (error) {
			if (error instanceof HypervergeResultsRateLimitedError) {
				throw new HypervergeRateLimitError(undefined, transactionId)
			}
			throw error
		}
		this.logger.log(
			`HV_RESULTS_CALL endpoint=${source} via=kyc_logs transactionId=${transactionId}`
		)

		const idvBase = hypervergeResultsApiBase()
		const idvFallback = hypervergeResultsFallbackBase()
		if (source === "output") {
			return postIdvJson({
				...auth,
				primaryUrl: `${idvBase}/v1/output`,
				fallbackUrl: `${idvFallback}/v1/output`,
				body: { transactionId, sendDebugInfo: "yes" },
				onPrimaryNetworkError: error => {
					this.logger.warn(`Output API primary failed: ${String(error)}`)
				},
			})
		}
		return postIdvJson({
			...auth,
			primaryUrl: `${idvBase}/v1/link-kyc/results`,
			fallbackUrl: `${idvFallback}/v1/link-kyc/results`,
			body: {
				transactionId,
				sendUserDetails: "yes",
				generateNewLinks: "yes",
				bucketPathFlag: "yes",
				sendFlag: "no",
				includePreviousAttempts: "yes",
			},
			onPrimaryNetworkError: error => {
				this.logger.warn(`Logs API primary failed: ${String(error)}`)
			},
		})
	}

	private async rememberSource(
		transactionId: string,
		prior: HypervergeLogsSource | null,
		next: HypervergeLogsSource
	): Promise<void> {
		if (prior === next) return
		await rememberHypervergeLogsSource(transactionId, next).catch((error: unknown) => {
			this.logger.warn(
				`Failed to remember HyperVerge logs source transactionId=${transactionId}: ${String(error)}`
			)
		})
	}

	/** Once HyperVerge has settled on a status, later lookups read it from the DB instead. */
	private async saveSnapshot(
		transactionId: string,
		slot: HypervergeResultsSlot,
		logs: HyperVergeLogsApiResponse,
		source: HypervergeLogsSource
	): Promise<void> {
		if (!logsHaveSettledApplicationStatus(logs)) return
		await saveHypervergeResultsSnapshot(transactionId, slot, { logs, source }).catch(
			(error: unknown) => {
				this.logger.warn(
					`Failed to save HyperVerge results snapshot transactionId=${transactionId}: ${String(error)}`
				)
			}
		)
	}
}
