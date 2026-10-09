import { Injectable, Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"

import { env } from "@/config/env.config"

import { hypervergeAuthTokenBases } from "./hyperverge-idv-base"
import type { HypervergeWorkflowKind } from "./hyperverge-workflow"

const DEFAULT_ONBOARDING_WORKFLOW = "workflow_onboarding"
const DEFAULT_FACEAUTH_WORKFLOW = "workflow_liveness_faceauth"

/** Plain `liveness` only survives on historical transaction rows; nothing starts it anymore. */
type HypervergeSdkWorkflowKind = Exclude<HypervergeWorkflowKind, "liveness">

export interface HypervergeStartAttemptResult {
	transactionId: string
	sdkToken: string | null
	appId: string | null
	workflowId: string
	sdkVersion: string
}

interface AuthTokenApiResponse {
	status: string
	statusCode?: number
	result?: {
		authToken: string
	}
}

/** How long to go straight to the host that last minted a token before re-probing the primary. */
export const HYPERVERGE_AUTH_HOST_STICKY_MS = 6 * 60 * 60_000

let preferredAuthHost: { base: string; at: number } | null = null

/** Try the host that last worked first, so a 404ing primary isn't hit on every attempt. */
function orderAuthTokenBases(bases: string[], now: number): string[] {
	if (!preferredAuthHost) return bases
	if (
		now - preferredAuthHost.at >= HYPERVERGE_AUTH_HOST_STICKY_MS ||
		!bases.includes(preferredAuthHost.base)
	) {
		preferredAuthHost = null
		return bases
	}
	const preferred = preferredAuthHost.base
	return [preferred, ...bases.filter(base => base !== preferred)]
}

/** Test helper. */
export function resetHypervergeAuthHostPreferenceForTests(): void {
	preferredAuthHost = null
}

/**
 * HyperVerge Web SDK auth: POST {idv}/v2/auth/token (transaction-scoped).
 * @see https://documentation.hyperverge.co/other-resources/authentication
 */
@Injectable()
export class HypervergeClient {
	private readonly logger = new Logger(HypervergeClient.name)

	resolveWorkflowId(workflowKind: HypervergeSdkWorkflowKind = "onboarding"): string {
		if (workflowKind === "faceauth") {
			return env.HYPERVERGE_FACEAUTH_WORKFLOW_ID?.trim() || DEFAULT_FACEAUTH_WORKFLOW
		}
		return env.HYPERVERGE_WORKFLOW_ID?.trim() || DEFAULT_ONBOARDING_WORKFLOW
	}

	workflowMetadata(
		workflowKind: HypervergeSdkWorkflowKind = "onboarding"
	): Pick<HypervergeStartAttemptResult, "appId" | "workflowId" | "sdkVersion"> {
		return {
			appId: env.HYPERVERGE_APP_ID?.trim() || null,
			workflowId: this.resolveWorkflowId(workflowKind),
			sdkVersion: env.HYPERVERGE_WEB_SDK_VERSION?.trim() || "11.5.0",
		}
	}

	/**
	 * Mint JWT for HyperKYC Web SDK. Returns null if app credentials are missing or token API fails (local dev).
	 */
	async getAuthTokenForTransaction(
		transactionId: string,
		workflowKind: HypervergeSdkWorkflowKind = "onboarding"
	): Promise<string | null> {
		const appId = env.HYPERVERGE_APP_ID?.trim()
		const appKey = env.HYPERVERGE_APP_KEY?.trim()
		const workflowId = this.resolveWorkflowId(workflowKind)
		if (!appId || !appKey) {
			return null
		}

		const body = JSON.stringify({
			appId,
			appKey,
			expiry: 3600,
			transactionId,
			workflowId,
			authenticateOnResume: "no",
		})

		const post = async (url: string) =>
			fetch(url, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body,
			})

		const configured = hypervergeAuthTokenBases()
		const bases = orderAuthTokenBases(configured, Date.now())
		const failures: string[] = []

		for (const base of bases) {
			const url = `${base}/v2/auth/token`
			let response: Response
			try {
				response = await post(url)
			} catch (networkErr) {
				failures.push(`${base}: network ${String(networkErr)}`)
				continue
			}

			const text = await response.text()
			if (!response.ok) {
				failures.push(`${base}: HTTP ${response.status} ${text.slice(0, 120)}`)
				continue
			}

			let parsed: AuthTokenApiResponse
			try {
				parsed = JSON.parse(text) as AuthTokenApiResponse
			} catch {
				failures.push(`${base}: non-JSON body`)
				continue
			}

			const token = parsed.result?.authToken
			if (parsed.status !== "success" || typeof token !== "string" || token.length === 0) {
				failures.push(`${base}: unexpected body ${text.slice(0, 120)}`)
				continue
			}

			// Keep the original timestamp while the preferred host keeps working so the primary is re-probed.
			if (base === configured[0]) {
				preferredAuthHost = null
			} else if (preferredAuthHost?.base !== base) {
				preferredAuthHost = { base, at: Date.now() }
			}
			if (failures.length > 0) {
				this.logger.warn(
					`Hyperverge auth token minted via ${base} after ${failures.length} failed host(s): ${failures.join(" | ")}`
				)
			}
			return token
		}

		preferredAuthHost = null
		this.logger.warn(`Hyperverge auth token exhausted all hosts: ${failures.join(" | ")}`)
		return null
	}

	/**
	 * Begins a new SDK attempt: generates a correlation `transactionId` and mints a transaction-scoped SDK token when configured.
	 */
	async startAttempt(
		userId: string,
		workflowKind: HypervergeSdkWorkflowKind = "onboarding"
	): Promise<HypervergeStartAttemptResult> {
		void userId
		const meta = this.workflowMetadata(workflowKind)
		const transactionId = randomUUID()
		let sdkToken: string | null = null
		try {
			sdkToken = await this.getAuthTokenForTransaction(transactionId, workflowKind)
		} catch (e) {
			this.logger.warn(
				`Hyperverge getAuthTokenForTransaction threw: ${e instanceof Error ? e.message : String(e)}`
			)
			sdkToken = null
		}
		return {
			transactionId,
			sdkToken,
			appId: meta.appId,
			workflowId: meta.workflowId,
			sdkVersion: meta.sdkVersion,
		}
	}
}
