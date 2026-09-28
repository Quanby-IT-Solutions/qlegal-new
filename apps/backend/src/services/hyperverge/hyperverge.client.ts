import { Injectable, Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"

import { env } from "@/config/env.config"

import { hypervergeAuthTokenBases } from "./hyperverge-idv-base"
import type { HypervergeWorkflowKind } from "./hyperverge-workflow"

const DEFAULT_ONBOARDING_WORKFLOW = "workflow_onboarding"
const DEFAULT_LIVENESS_WORKFLOW = "workflow_liveness"
const DEFAULT_FACEAUTH_WORKFLOW = "workflow_liveness_faceauth"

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

/**
 * HyperVerge Web SDK auth: POST {idv}/v2/auth/token (transaction-scoped).
 * @see https://documentation.hyperverge.co/other-resources/authentication
 */
@Injectable()
export class HypervergeClient {
	private readonly logger = new Logger(HypervergeClient.name)

	resolveWorkflowId(workflowKind: HypervergeWorkflowKind = "onboarding"): string {
		if (workflowKind === "liveness") {
			return env.HYPERVERGE_LIVENESS_WORKFLOW_ID?.trim() || DEFAULT_LIVENESS_WORKFLOW
		}
		if (workflowKind === "faceauth") {
			return env.HYPERVERGE_FACEAUTH_WORKFLOW_ID?.trim() || DEFAULT_FACEAUTH_WORKFLOW
		}
		return env.HYPERVERGE_WORKFLOW_ID?.trim() || DEFAULT_ONBOARDING_WORKFLOW
	}

	workflowMetadata(
		workflowKind: HypervergeWorkflowKind = "onboarding"
	): Pick<HypervergeStartAttemptResult, "appId" | "workflowId" | "sdkVersion"> {
		return {
			appId: env.HYPERVERGE_APP_ID?.trim() || null,
			workflowId: this.resolveWorkflowId(workflowKind),
			sdkVersion: env.HYPERVERGE_WEB_SDK_VERSION?.trim() || "10.3.0",
		}
	}

	/**
	 * Mint JWT for HyperKYC Web SDK. Returns null if app credentials are missing or token API fails (local dev).
	 */
	async getAuthTokenForTransaction(
		transactionId: string,
		workflowKind: HypervergeWorkflowKind = "onboarding"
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

		const bases = hypervergeAuthTokenBases()
		let lastError = ""

		for (let i = 0; i < bases.length; i++) {
			const url = `${bases[i]}/v2/auth/token`
			let response: Response
			try {
				response = await post(url)
			} catch (networkErr) {
				lastError = `network ${String(networkErr)}`
				this.logger.warn(`Hyperverge auth token fetch failed (${url}): ${lastError}`)
				continue
			}

			const text = await response.text()
			if (!response.ok) {
				lastError = `HTTP ${response.status} ${text.slice(0, 200)}`
				this.logger.warn(
					`Hyperverge auth token error on ${url}: ${lastError}${
						i < bases.length - 1 ? "; trying next host" : ""
					}`
				)
				continue
			}

			let parsed: AuthTokenApiResponse
			try {
				parsed = JSON.parse(text) as AuthTokenApiResponse
			} catch {
				lastError = "non-JSON body"
				this.logger.warn(`Hyperverge auth token returned non-JSON from ${url}`)
				continue
			}

			const token = parsed.result?.authToken
			if (parsed.status !== "success" || typeof token !== "string" || token.length === 0) {
				lastError = text.slice(0, 200)
				this.logger.warn(`Hyperverge auth token unexpected body from ${url}: ${lastError}`)
				continue
			}

			if (i > 0) {
				this.logger.warn(`Hyperverge auth token minted via fallback host ${bases[i]}`)
			}
			return token
		}

		this.logger.warn(`Hyperverge auth token exhausted all hosts; last error: ${lastError}`)
		return null
	}

	/**
	 * Begins a new SDK attempt: generates a correlation `transactionId` and mints a transaction-scoped SDK token when configured.
	 */
	async startAttempt(
		userId: string,
		workflowKind: HypervergeWorkflowKind = "onboarding"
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
