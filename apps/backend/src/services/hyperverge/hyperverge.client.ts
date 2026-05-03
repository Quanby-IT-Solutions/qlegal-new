import { randomUUID } from "node:crypto"

import { Injectable, Logger } from "@nestjs/common"

import { env } from "@/config/env.config"

export interface HypervergeStartAttemptResult {
	transactionId: string
	sdkToken: string | null
	appId: string | null
	workflowId: string
	sdkVersion: string
}

/**
 * Thin adapter around Hyperverge auth + workflow metadata (legacy `quanby-legal-v2` used POST /login).
 */
@Injectable()
export class HypervergeClient {
	private readonly logger = new Logger(HypervergeClient.name)

	workflowMetadata(): Pick<HypervergeStartAttemptResult, "appId" | "workflowId" | "sdkVersion"> {
		return {
			appId: env.HYPERVERGE_APP_ID?.trim() || null,
			workflowId: env.HYPERVERGE_WORKFLOW_ID?.trim() || "workflow_onboarding",
			sdkVersion: env.HYPERVERGE_WEB_SDK_VERSION?.trim() || "10.3.0",
		}
	}

	async mintSdkToken(): Promise<string | null> {
		const appId = env.HYPERVERGE_APP_ID?.trim()
		const appKey = env.HYPERVERGE_APP_KEY?.trim()
		if (!appId || !appKey) {
			return null
		}

		const base = (env.HYPERVERGE_AUTH_BASE_URL ?? "https://auth.hyperverge.co").replace(/\/$/, "")
		const res = await fetch(`${base}/login`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ appId, appKey, expiry: 600 }),
		})

		const text = await res.text()
		if (!res.ok) {
			this.logger.warn(`Hyperverge login failed: HTTP ${res.status} ${text.slice(0, 400)}`)
			throw new Error(`Hyperverge login failed (${res.status})`)
		}

		let data: unknown
		try {
			data = JSON.parse(text) as unknown
		} catch {
			throw new Error("Hyperverge login returned non-JSON")
		}

		const root = data as { result?: { token?: string }; token?: string }
		const token = root.result?.token ?? root.token
		return typeof token === "string" && token.length > 0 ? token : null
	}

	/**
	 * Begins a new SDK attempt: generates a correlation `transactionId` and optionally mints a short-lived SDK token.
	 */
	async startAttempt(userId: string): Promise<HypervergeStartAttemptResult> {
		void userId
		const meta = this.workflowMetadata()
		const transactionId = randomUUID()
		const sdkToken = await this.mintSdkToken()
		return {
			transactionId,
			sdkToken,
			appId: meta.appId,
			workflowId: meta.workflowId,
			sdkVersion: meta.sdkVersion,
		}
	}
}
