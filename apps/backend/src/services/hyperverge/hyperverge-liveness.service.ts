import { Injectable, Logger } from "@nestjs/common"

import {
	acquireHypervergeResultsBudget,
	HypervergeResultsRateLimitedError,
} from "@/services/hyperverge/hyperverge-results-rate-limit"
import { env } from "@/config/env.config"

import { extractFaceAuthDecision } from "./hyperverge-dedupe-faceauth"
import {
	hypervergeHostedStartBases,
	hypervergeResultsApiBase,
	hypervergeResultsFallbackBase,
} from "./hyperverge-idv-base"
import { hypervergeLogsRequestTimeoutMs } from "./hyperverge-kyc-logs-retry"

export interface LivenessDecisionResult {
	isLive: boolean
	actionPassed: boolean
	isApproved: boolean
	message: string
	qualityIssues: string[]
	liveFaceValue: "yes" | "no" | "unknown"
	summaryAction: "pass" | "fail" | "unknown"
	/** Face Authentication against the dedupe-enrolled face; absent for plain liveness workflows. */
	faceAuthMatch?: "yes" | "no" | "unknown"
}

export const FACE_AUTH_MISMATCH_MESSAGE =
	"Face Authentication: Your face does not match your verified identity."

export interface HostedWorkflowConfig {
	workflowId: string
	transactionId: string
	redirectUrl: string
	inputs?: Record<string, unknown>
	validateWorkflowInputs?: "yes" | "no"
	allowEmptyWorkflowInputs?: "yes" | "no"
	forceLaunchSDK?: "yes" | "no"
}

interface HostedWorkflowResponse {
	status: string
	result?: { startKycUrl?: string; error?: string }
}

interface OutputAPIResponse {
	status: string
	result?: {
		status: string
		transactionId: string
		summary?: { action: "pass" | "fail" }
		details?: Array<{
			attempts?: Array<{
				liveFace?: { value: "yes" | "no" }
				qualityChecks?: {
					eyesClosed?: { value: "yes" | "no" }
					occlusion?: { value: "yes" | "no" }
					multipleFaces?: { value: "yes" | "no" }
				}
			}>
		}>
	}
	decision?: LivenessDecisionResult
}

type QualityChecks = {
	eyesClosed?: { value: "yes" | "no" }
	occlusion?: { value: "yes" | "no" }
	multipleFaces?: { value: "yes" | "no" }
}

export type LivenessDecisionInputs = {
	liveFaceValue: "yes" | "no" | "unknown"
	summaryAction: "pass" | "fail" | "unknown"
	qualityChecks?: QualityChecks
	workflowFlags: string[]
	faceAuthMatch?: "yes" | "no" | "unknown"
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

/** HyperVerge QC dashboard empty-state under "Flags From Workflow". */
export const HYPERVERGE_NO_FLAGS_MESSAGE =
	"Nothing suspicious was detected. Hence, no flags were found."

function validateCredentials(): void {
	if (!env.HYPERVERGE_APP_ID?.trim() || !env.HYPERVERGE_APP_KEY?.trim()) {
		throw new Error(
			"HyperVerge credentials not configured. Set HYPERVERGE_APP_ID and HYPERVERGE_APP_KEY on the API."
		)
	}
}

/** Match HyperVerge dashboard module labels (e.g. "Face Match"). */
export function formatHypervergeModuleLabel(moduleId: string): string {
	const id = moduleId.toLowerCase().replace(/^module_/, "")
	if (id.includes("faceauth") || id.includes("face_auth") || id.includes("face-auth")) {
		return "Face Authentication"
	}
	if (id.includes("facematch") || id.includes("face_match") || id.includes("face-match")) {
		return "Face Match"
	}
	if (id.includes("liveness")) return "Liveness"
	if (id.includes("ocr") || id === "id") return "ID"
	return id
		.split(/[_-]+/)
		.filter(Boolean)
		.map(part => part.charAt(0).toUpperCase() + part.slice(1))
		.join(" ")
}

/** Pull "Flags From Workflow" strings from link-kyc/results `flagsFound`. */
export function extractWorkflowFlagsFromResults(result: unknown): string[] {
	if (!isRecord(result) || !Array.isArray(result.flagsFound)) return []

	const flags: string[] = []
	for (const entry of result.flagsFound) {
		if (!isRecord(entry)) continue
		const moduleId = typeof entry.module === "string" ? entry.module : "Workflow"
		const label = formatHypervergeModuleLabel(moduleId)
		const flagMap = entry.flags
		if (!isRecord(flagMap)) continue
		for (const message of Object.values(flagMap)) {
			if (typeof message !== "string" || !message.trim()) continue
			flags.push(`${label}: ${message.trim()}`)
		}
	}
	return flags
}

function yesNoValue(v: unknown): "yes" | "no" | undefined {
	if (!isRecord(v)) return undefined
	return v.value === "yes" || v.value === "no" ? v.value : undefined
}

/**
 * Prefer link-kyc/results over /v1/output: output often only has application status
 * (auto_declined) while results include module_liveness + module_facematch + flagsFound.
 */
export function extractDecisionInputsFromLinkKycResults(
	payload: unknown
): LivenessDecisionInputs | null {
	if (!isRecord(payload) || !isRecord(payload.result)) return null
	const result = payload.result

	let liveFaceValue: "yes" | "no" | "unknown" = "unknown"
	let qualityChecks: QualityChecks | undefined
	let moduleFail = false

	if (Array.isArray(result.results)) {
		for (const entry of result.results) {
			if (!isRecord(entry)) continue
			const moduleId = typeof entry.moduleId === "string" ? entry.moduleId.toLowerCase() : ""
			const apiResponse = entry.apiResponse
			if (!isRecord(apiResponse) || !isRecord(apiResponse.result)) continue
			const moduleResult = apiResponse.result
			const details = isRecord(moduleResult.details) ? moduleResult.details : null
			const summary = isRecord(moduleResult.summary) ? moduleResult.summary : null
			if (summary?.action === "fail") moduleFail = true

			if (moduleId.includes("liveness") && details) {
				const live = yesNoValue(details.liveFace)
				if (live) liveFaceValue = live
				const qc = isRecord(details.qualityChecks) ? details.qualityChecks : null
				if (qc) {
					qualityChecks = {
						eyesClosed: yesNoValue(qc.eyesClosed)
							? { value: yesNoValue(qc.eyesClosed)! }
							: undefined,
						occlusion: yesNoValue(qc.faceOccluded ?? qc.occlusion)
							? { value: yesNoValue(qc.faceOccluded ?? qc.occlusion)! }
							: undefined,
						multipleFaces: yesNoValue(qc.multipleFaces)
							? { value: yesNoValue(qc.multipleFaces)! }
							: undefined,
					}
				}
			}

			// Module-level flag object (same text as dashboard)
			if (isRecord(entry.flag) && typeof entry.flag.message === "string" && entry.flag.message) {
				// collected via flagsFound below; keep moduleFail accurate
				moduleFail = true
			}
		}
	}

	const workflowFlags = extractWorkflowFlagsFromResults(result)
	const faceAuth = extractFaceAuthDecision(result)
	if (faceAuth?.match === "no") moduleFail = true
	const applicationStatus =
		typeof result.applicationStatus === "string" ? result.applicationStatus : undefined
	const summaryAction = mapStatusToAction(
		applicationStatus ?? (moduleFail ? "fail" : liveFaceValue === "yes" ? "pass" : undefined)
	)

	return {
		liveFaceValue,
		summaryAction: faceAuth?.match === "no" ? "fail" : summaryAction,
		qualityChecks,
		workflowFlags,
		...(faceAuth ? { faceAuthMatch: faceAuth.match } : {}),
	}
}

export function makeLivenessDecision(
	liveFaceValue: string | undefined,
	summaryAction: string | undefined,
	qualityChecks?: QualityChecks,
	workflowFlags: string[] = [],
	faceAuthMatch?: "yes" | "no" | "unknown"
): LivenessDecisionResult {
	const faceAuthFailed = faceAuthMatch === "no"
	const isLive =
		liveFaceValue === "yes" || (liveFaceValue === "unknown" && summaryAction === "pass")
	const actionPassed = summaryAction === "pass" && !faceAuthFailed
	const isApproved = actionPassed

	const qualityIssues: string[] = [...workflowFlags]
	if (
		faceAuthFailed &&
		!qualityIssues.some(issue => issue.toLowerCase().startsWith("face authentication"))
	) {
		qualityIssues.unshift(FACE_AUTH_MISMATCH_MESSAGE)
	}
	if (qualityChecks?.eyesClosed?.value === "yes") qualityIssues.push("Eyes closed detected")
	if (qualityChecks?.occlusion?.value === "yes") qualityIssues.push("Face occlusion detected")
	if (qualityChecks?.multipleFaces?.value === "yes") qualityIssues.push("Multiple faces detected")

	// Match HyperVerge dashboard "Flags From Workflow" empty state on approve.
	if (isApproved && qualityIssues.length === 0) {
		qualityIssues.push(HYPERVERGE_NO_FLAGS_MESSAGE)
	}

	let message: string
	if (isApproved) {
		message = "Liveness verification successful."
	} else if (qualityIssues.length > 0) {
		message = qualityIssues[0]!
	} else if (!isLive && !actionPassed) {
		message = "Liveness verification failed. No live face detected."
	} else if (!actionPassed) {
		message = "Liveness verification failed."
	} else {
		message = "Unable to determine liveness status."
	}

	return {
		isLive,
		actionPassed,
		isApproved,
		message,
		qualityIssues,
		liveFaceValue: liveFaceValue === "yes" || liveFaceValue === "no" ? liveFaceValue : "unknown",
		summaryAction: faceAuthFailed
			? "fail"
			: summaryAction === "pass" || summaryAction === "fail"
				? summaryAction
				: "unknown",
		...(faceAuthMatch ? { faceAuthMatch } : {}),
	}
}

/** True when we only have a coarse fail and likely missed Face Match / workflow flags. */
export function isSparseFailDecision(decision: LivenessDecisionResult | null | undefined): boolean {
	if (!decision || decision.isApproved) return false
	if (decision.qualityIssues.length > 0) return false
	return (
		decision.liveFaceValue === "unknown" ||
		decision.message.toLowerCase().includes("no live face detected")
	)
}

function mapStatusToAction(status: string | undefined): "pass" | "fail" | "unknown" {
	if (!status) return "unknown"
	const s = status.toLowerCase()
	if (s.includes("approved") || s === "pass") return "pass"
	if (s.includes("declined") || s.includes("rejected") || s === "fail") return "fail"
	return "fail"
}

function parseHyperVergeErrorMessage(responseText: string): string {
	try {
		const parsed = JSON.parse(responseText) as HostedWorkflowResponse
		const err = parsed?.result?.error
		if (typeof err === "string" && err.trim()) return err
	} catch {
		// ignore
	}
	return responseText
}

/** Prefer the last host that successfully started a hosted workflow (avoids SGP→429 loops). */
let lastSuccessfulHostedStartBase: string | null = null

@Injectable()
export class HypervergeLivenessService {
	private readonly logger = new Logger(HypervergeLivenessService.name)

	faceAuthWorkflowId(): string {
		return env.HYPERVERGE_FACEAUTH_WORKFLOW_ID?.trim() || "workflow_liveness_faceauth"
	}

	/** Workflow inputs that point face auth at the dedupe-enrolled onboarding record. */
	faceAuthInputs(enrolledUid: string): Record<string, unknown> {
		const key = env.HYPERVERGE_FACEAUTH_UID_INPUT_KEY?.trim() || "uid"
		return { [key]: enrolledUid }
	}

	async startHostedWorkflow(config: HostedWorkflowConfig): Promise<HostedWorkflowResponse> {
		validateCredentials()
		const appId = env.HYPERVERGE_APP_ID!.trim()
		const appKey = env.HYPERVERGE_APP_KEY!.trim()

		const requestBody = {
			workflowId: config.workflowId,
			transactionId: config.transactionId,
			redirectUrl: config.redirectUrl,
			...(config.inputs ? { inputs: config.inputs } : {}),
			...(config.validateWorkflowInputs
				? { validateWorkflowInputs: config.validateWorkflowInputs }
				: {}),
			...(config.allowEmptyWorkflowInputs
				? { allowEmptyWorkflowInputs: config.allowEmptyWorkflowInputs }
				: {}),
			...(config.forceLaunchSDK ? { forceLaunchSDK: config.forceLaunchSDK } : {}),
		}

		const post = async (url: string) =>
			fetch(url, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					appId,
					appKey,
				},
				body: JSON.stringify(requestBody),
			})

		// Logs/Output stay on Singapore (Rohan). Hosted start prefers India while SGP returns 500.
		const preferred = lastSuccessfulHostedStartBase
		const bases = [
			...(preferred ? [preferred] : []),
			...hypervergeHostedStartBases().filter(host => host !== preferred),
		]
		let lastError = ""

		for (let i = 0; i < bases.length; i++) {
			const url = `${bases[i]}/v1/link-kyc/start`
			let response: Response
			try {
				response = await post(url)
			} catch (e) {
				lastError = `network ${String(e)}`
				this.logger.warn(`link-kyc/start failed (${url}): ${lastError}`)
				continue
			}

			const responseText = await response.text()
			if (response.status === 429) {
				throw new Error(
					"HyperVerge rate limit exceeded while starting liveness. Wait about a minute, then try again."
				)
			}
			if (!response.ok) {
				lastError = `HTTP ${response.status} ${parseHyperVergeErrorMessage(responseText).slice(0, 200)}`
				this.logger.warn(
					`link-kyc/start error on ${url}: ${lastError}${
						i < bases.length - 1 ? "; trying next host" : ""
					}`
				)
				continue
			}

			let result: HostedWorkflowResponse
			try {
				result = JSON.parse(responseText) as HostedWorkflowResponse
			} catch {
				lastError = `non-JSON body: ${responseText.slice(0, 200)}`
				this.logger.warn(`link-kyc/start returned non-JSON from ${url}`)
				continue
			}

			const startUrl = result.result?.startKycUrl
			if (result.status !== "success" || !startUrl) {
				lastError =
					typeof result.result?.error === "string" && result.result.error.length > 0
						? result.result.error
						: `Unexpected response: ${responseText.slice(0, 200)}`
				this.logger.warn(`link-kyc/start unexpected body from ${url}: ${lastError}`)
				continue
			}

			lastSuccessfulHostedStartBase = bases[i]!
			if (i > 0 || preferred) {
				this.logger.warn(`link-kyc/start succeeded via host ${bases[i]}`)
			}
			return result
		}

		throw new Error(
			`HyperVerge link-kyc API error: exhausted hosts — ${lastError || "no healthy upstream"}`
		)
	}

	/** Full module results + flagsFound (what the HyperVerge QC dashboard shows). */
	async getLinkKycResults(transactionId: string): Promise<unknown> {
		await acquireHypervergeResultsBudget()
		validateCredentials()
		this.logger.log(`HV_RESULTS_CALL endpoint=link_kyc via=liveness transactionId=${transactionId}`)
		const appId = env.HYPERVERGE_APP_ID!.trim()
		const appKey = env.HYPERVERGE_APP_KEY!.trim()

		const requestBody = {
			transactionId,
			sendUserDetails: "yes",
			generateNewLinks: "no",
			bucketPathFlag: "no",
			sendFlag: "yes",
			includePreviousAttempts: "yes",
		}

		const post = async (url: string) =>
			fetch(url, {
				method: "POST",
				headers: { "Content-Type": "application/json", appId, appKey },
				body: JSON.stringify(requestBody),
				signal: AbortSignal.timeout(hypervergeLogsRequestTimeoutMs()),
			})

		const idvBase = hypervergeResultsApiBase()
		const primary = `${idvBase}/v1/link-kyc/results`
		const fallback = `${hypervergeResultsFallbackBase()}/v1/link-kyc/results`

		let response: Response
		try {
			response = await post(primary)
		} catch (e) {
			this.logger.warn(`Primary link-kyc/results failed: ${String(e)}`)
			response = await post(fallback)
		}

		const responseText = await response.text()
		if (!response.ok) {
			throw new Error(
				`HyperVerge link-kyc/results error: ${response.status} - ${responseText.slice(0, 400)}`
			)
		}

		return JSON.parse(responseText) as unknown
	}

	async getWorkflowOutput(transactionId: string): Promise<OutputAPIResponse> {
		await acquireHypervergeResultsBudget()
		validateCredentials()
		this.logger.log(`HV_RESULTS_CALL endpoint=output via=liveness transactionId=${transactionId}`)
		const appId = env.HYPERVERGE_APP_ID!.trim()
		const appKey = env.HYPERVERGE_APP_KEY!.trim()

		const requestBody = { transactionId, sendDebugInfo: "yes" }
		const post = async (url: string) =>
			fetch(url, {
				method: "POST",
				headers: { "Content-Type": "application/json", appId, appKey },
				body: JSON.stringify(requestBody),
				signal: AbortSignal.timeout(hypervergeLogsRequestTimeoutMs()),
			})

		const idvBase = hypervergeResultsApiBase()
		const primary = `${idvBase}/v1/output`
		const fallback = `${hypervergeResultsFallbackBase()}/v1/output`

		let response: Response
		try {
			response = await post(primary)
		} catch (e) {
			this.logger.warn(`Primary output API failed: ${String(e)}`)
			response = await post(fallback)
		}

		const responseText = await response.text()
		if (!response.ok) {
			throw new Error(
				`HyperVerge output API error: ${response.status} - ${responseText.slice(0, 400)}`
			)
		}

		const result = JSON.parse(responseText) as OutputAPIResponse
		if (result.status !== "success") {
			throw new Error(`HyperVerge output error: ${responseText.slice(0, 400)}`)
		}

		let liveFaceValue: "yes" | "no" | "unknown" = "unknown"
		let qualityChecks: QualityChecks | undefined
		let workflowFlags: string[] = []

		if (result.result?.details && Array.isArray(result.result.details)) {
			for (const detail of result.result.details) {
				for (const attempt of detail.attempts ?? []) {
					if (attempt.liveFace) {
						liveFaceValue = attempt.liveFace.value
						qualityChecks = attempt.qualityChecks
						break
					}
				}
				if (liveFaceValue !== "unknown") break
			}
		}

		let finalAction = result.result?.summary?.action ?? mapStatusToAction(result.result?.status)
		let faceAuthMatch = extractFaceAuthDecision(result.result)?.match

		// /v1/output often returns only { status: auto_declined } with no module details.
		// Enrich from link-kyc/results so Face Match flags match the HyperVerge dashboard.
		try {
			const logs = await this.getLinkKycResults(transactionId)
			const enriched = extractDecisionInputsFromLinkKycResults(logs)
			if (enriched) {
				if (enriched.liveFaceValue !== "unknown") liveFaceValue = enriched.liveFaceValue
				if (enriched.qualityChecks) qualityChecks = enriched.qualityChecks
				if (enriched.workflowFlags.length) workflowFlags = enriched.workflowFlags
				if (enriched.summaryAction !== "unknown") finalAction = enriched.summaryAction
				if (enriched.faceAuthMatch && enriched.faceAuthMatch !== "unknown") {
					faceAuthMatch = enriched.faceAuthMatch
				}
			}
		} catch (e) {
			if (e instanceof HypervergeResultsRateLimitedError) {
				this.logger.warn(
					`Skipped link-kyc/results enrich for ${transactionId}: Results RPM budget exhausted`
				)
			} else {
				this.logger.warn(
					`Could not enrich liveness decision from link-kyc/results: ${e instanceof Error ? e.message : String(e)}`
				)
			}
		}

		const decision = makeLivenessDecision(
			liveFaceValue,
			finalAction,
			qualityChecks,
			workflowFlags,
			faceAuthMatch
		)

		return { ...result, decision }
	}
}
