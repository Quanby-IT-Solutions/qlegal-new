import { Injectable, Logger } from "@nestjs/common"

import { env } from "@/config/env.config"
import { isHypervergeTxnPermanentlySkippedByHvId } from "@/modules/v1/onboarding/lib/hyperverge-txn-not-found"

import { hypervergeResultsApiBase, hypervergeResultsFallbackBase } from "./hyperverge-idv-base"
import {
	assertHypervergeResultsBudget,
	HypervergeResultsRateLimitedError,
} from "./hyperverge-results-rate-limit"

export interface HyperVergeLogsApiResponse {
	status: string
	result?: Record<string, unknown>
}

const TRANSACTION_NOT_FOUND_RE = /transaction\s*id not found/i

type IdvJsonResult = { ok: boolean; status: number; text: string }

/** Both Link KYC and `/v1/output` reported that HyperVerge has no record for this ID. */
export class HypervergeTransactionNotFoundError extends Error {
	readonly transactionId: string
	readonly status: number

	constructor(transactionId: string, status: number, body: string) {
		super(`HyperVerge Logs API error: ${status} - ${body.slice(0, 400)}`)
		this.name = "HypervergeTransactionNotFoundError"
		this.transactionId = transactionId
		this.status = status
	}
}

/** HyperVerge Logs API returned HTTP 429 — callers should abort the batch. */
export class HypervergeRateLimitError extends Error {
	readonly status = 429

	constructor(body: string) {
		super(`HyperVerge Logs API error: 429 - ${body.slice(0, 400)}`)
		this.name = "HypervergeRateLimitError"
	}
}

/** Link KYC results 422 this for Web SDK workflow IDs; those live on `/v1/output`. */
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

const looksLikeUrl = (v: unknown): v is string =>
	typeof v === "string" && /^https?:\/\/\S+$/i.test(v)

export function pickBestFaceImageUrlFromLogs(logs: HyperVergeLogsApiResponse): string | null {
	const root = logs.result ?? {}
	const scoreKey = (k: string): number => {
		const key = k.toLowerCase()
		// ID card crops also match "cropped"; the KYC selfie is the real face reference.
		if (key.includes("selfie")) return 130
		if (key.includes("cropped")) return 120
		if (key.includes("face")) return 100
		if (key.includes("startkyc") || key.includes("link")) return -50
		return 10
	}

	const candidates: Array<{ url: string; score: number }> = []
	let visited = 0

	const walk = (node: unknown, depth: number, parentKey: string | null) => {
		if (visited++ > 700 || depth > 7) return
		if (looksLikeUrl(node) && parentKey) {
			const score = scoreKey(parentKey)
			if (score > 0) candidates.push({ url: node, score })
			return
		}
		if (Array.isArray(node)) {
			for (const item of node) walk(item, depth + 1, parentKey)
			return
		}
		if (isRecord(node)) {
			for (const [k, v] of Object.entries(node)) walk(v, depth + 1, k)
		}
	}

	walk(root, 0, null)
	candidates.sort((a, b) => b.score - a.score)
	return candidates[0]?.url ?? null
}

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

function parseLogsResponse(res: IdvJsonResult): HyperVergeLogsApiResponse | null {
	if (isHypervergeRateLimitStatus(res.status)) {
		throw new HypervergeRateLimitError(res.text)
	}
	if (isHypervergeTransactionNotFound(res.status, res.text)) return null
	if (!res.ok) {
		throw new Error(`HyperVerge Logs API error: ${res.status} - ${res.text.slice(0, 400)}`)
	}
	return JSON.parse(res.text) as HyperVergeLogsApiResponse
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

@Injectable()
export class HypervergeKycLogsService {
	private readonly logger = new Logger(HypervergeKycLogsService.name)

	async getKycLogs(transactionId: string): Promise<HyperVergeLogsApiResponse> {
		if (await isHypervergeTxnPermanentlySkippedByHvId(transactionId)) {
			throw new HypervergeTransactionNotFoundError(
				transactionId,
				404,
				'{"error":"Transaction id not found"}'
			)
		}

		const appId = env.HYPERVERGE_APP_ID?.trim()
		const appKey = env.HYPERVERGE_APP_KEY?.trim()
		if (!appId || !appKey) {
			throw new Error("HyperVerge credentials not configured")
		}

		const idvBase = hypervergeResultsApiBase()
		const idvFallback = hypervergeResultsFallbackBase()
		const auth = { appId, appKey }

		try {
			assertHypervergeResultsBudget(1)
		} catch (error) {
			if (error instanceof HypervergeResultsRateLimitedError) {
				throw new HypervergeRateLimitError(error.message)
			}
			throw error
		}

		const linkKyc = await postIdvJson({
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

		const fromLinkKyc = parseLogsResponse(linkKyc)
		if (logsHaveKycPayload(fromLinkKyc)) return fromLinkKyc!

		const linkMissing = isHypervergeTransactionNotFound(linkKyc.status, linkKyc.text)
		this.logger.warn(
			linkMissing
				? `link-kyc/results transaction not found; trying /v1/output transactionId=${transactionId}`
				: `link-kyc/results has no KYC payload; trying /v1/output transactionId=${transactionId}`
		)

		try {
			assertHypervergeResultsBudget(1)
		} catch (error) {
			if (error instanceof HypervergeResultsRateLimitedError) {
				throw new HypervergeRateLimitError(error.message)
			}
			throw error
		}

		const output = await postIdvJson({
			...auth,
			primaryUrl: `${idvBase}/v1/output`,
			fallbackUrl: `${idvFallback}/v1/output`,
			body: { transactionId, sendDebugInfo: "yes" },
			onPrimaryNetworkError: error => {
				this.logger.warn(`Output API primary failed: ${String(error)}`)
			},
		})

		const fromOutput = parseLogsResponse(output)
		if (logsHaveKycPayload(fromOutput)) return fromOutput!

		if (isHypervergeTransactionNotFound(output.status, output.text)) {
			throw new HypervergeTransactionNotFoundError(transactionId, output.status, output.text)
		}

		// Link KYC often 422s for Web SDK IDs that only exist on /v1/output. If output also
		// has no usable KYC payload after a missing Link KYC response, treat as permanently gone
		// (including empty 200 bodies that used to soft-loop as missing_application_status).
		if (linkMissing && !logsHaveKycPayload(fromOutput)) {
			throw new HypervergeTransactionNotFoundError(
				transactionId,
				output.status,
				output.text.trim() || '{"error":"Transaction id not found"}'
			)
		}

		throw new Error(`HyperVerge Logs API error: ${output.status} - ${output.text.slice(0, 400)}`)
	}

	async fetchImageUrlAsDataUrl(url: string): Promise<string | null> {
		try {
			const imgRes = await fetch(url)
			if (!imgRes.ok) return null
			const contentType = imgRes.headers.get("content-type") ?? "image/jpeg"
			const arrayBuffer = await imgRes.arrayBuffer()
			const base64 = Buffer.from(arrayBuffer).toString("base64")
			return `data:${contentType};base64,${base64}`
		} catch {
			return null
		}
	}
}
