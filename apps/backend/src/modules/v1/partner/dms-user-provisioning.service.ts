import { Injectable, Logger } from "@nestjs/common"
import { and, eq, gt } from "drizzle-orm"

import type { AuthEmailSignUpPayload } from "@repo/auth"
import { dmsUserProvisioning, integrationApiKeys, partnerDocumentHandoffs } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import {
	hashPartnerSecret,
	INTEGRATION_NOTARIZATION_SCOPE,
} from "@/modules/v1/external-api/lib/integration-api-key"

const REQUEST_TIMEOUT_MS = 15_000
const MAX_ATTEMPTS = 3
const MAX_RETRY_DELAY_MS = 30_000
const MAX_ERROR_LENGTH = 500
/** DMS `qlegalUserId` rule: starts with a letter/digit; letters, digits, `.`, `_`, `:`, `@`, `-`. */
const DMS_EXTERNAL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,127}$/
const HANDOFF_SOURCE_PATTERN = /^handoff:(qlh_[A-Za-z0-9_-]{20,200})$/
const PARTNER_SOURCE_PATTERN = /^partner:([A-Za-z0-9_-]{1,100})$/

type ProvisioningStatus = "succeeded" | "conflict" | "failed"

interface AttemptResult {
	status: ProvisioningStatus | "retry"
	statusCode: number | null
	dmsUserId?: string
	error?: string
	retryAfterMs?: number
}

function truncate(text: string): string {
	return text.length > MAX_ERROR_LENGTH ? `${text.slice(0, MAX_ERROR_LENGTH)}…` : text
}

function parseRetryAfterMs(header: string | null, attempt: number): number {
	const seconds = header ? Number(header) : Number.NaN
	const ms = Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 2 ** attempt * 1000
	return Math.min(ms, MAX_RETRY_DELAY_MS)
}

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
}

export function dmsProvisioningConfigured(): boolean {
	return Boolean(env.DMS_API_BASE_URL?.trim() && env.DMS_API_KEY?.trim())
}

/**
 * Creates a DMS account for a new QLegal email/password user who signed up from a DMS handoff
 * or referral link. The password only lives in memory for the duration of this call; failures
 * are recorded, not retried later.
 */
@Injectable()
export class DmsUserProvisioningService {
	private readonly logger = new Logger(DmsUserProvisioningService.name)

	async provisionOnSignUp({ user, password, signupSource }: AuthEmailSignUpPayload): Promise<void> {
		if (!dmsProvisioningConfigured()) return
		if (!(await this.isDmsSignupSource(signupSource))) return

		const [existing] = await db
			.select({ userId: dmsUserProvisioning.userId })
			.from(dmsUserProvisioning)
			.where(eq(dmsUserProvisioning.userId, user.id))
			.limit(1)
		if (existing) return

		if (!DMS_EXTERNAL_ID_PATTERN.test(user.id)) {
			await this.record(user.id, {
				status: "failed",
				statusCode: null,
				error: "User id not accepted by DMS",
			})
			return
		}
		if (password.length < 8 || password.length > 128) {
			await this.record(user.id, {
				status: "failed",
				statusCode: null,
				error: "Password length outside DMS limits (8–128)",
			})
			return
		}

		const name = user.name.trim().slice(0, 120)
		const body = JSON.stringify({
			qlegalUserId: user.id,
			email: user.email,
			password,
			...(name ? { name } : {}),
		})

		let result: AttemptResult = { status: "failed", statusCode: null }
		for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
			result = await this.attempt(body, attempt)
			if (result.status !== "retry") break
			if (attempt < MAX_ATTEMPTS) await sleep(result.retryAfterMs ?? 1000)
		}
		const final = {
			...result,
			status: result.status === "retry" ? "failed" : result.status,
		} as const

		if (final.status === "succeeded") {
			this.logger.log(`DMS account created for user ${user.id}`)
		} else {
			this.logger.warn(
				`DMS provisioning ${final.status} for user ${user.id} (HTTP ${final.statusCode ?? "n/a"}): ${final.error ?? ""}`
			)
		}
		await this.record(user.id, final)
	}

	/** `handoff:<token>` for an unexpired handoff, or `partner:<clientId>`, issued to the DMS key. */
	private async isDmsSignupSource(signupSource: string | null): Promise<boolean> {
		if (!signupSource) return false

		let apiKeyId: string | undefined
		const handoffToken = HANDOFF_SOURCE_PATTERN.exec(signupSource)?.[1]
		if (handoffToken) {
			const [handoff] = await db
				.select({ apiKeyId: partnerDocumentHandoffs.apiKeyId })
				.from(partnerDocumentHandoffs)
				.where(
					and(
						eq(partnerDocumentHandoffs.tokenHash, hashPartnerSecret(handoffToken)),
						gt(partnerDocumentHandoffs.expiresAt, new Date())
					)
				)
				.limit(1)
			apiKeyId = handoff?.apiKeyId
		} else {
			apiKeyId = PARTNER_SOURCE_PATTERN.exec(signupSource)?.[1]
		}
		if (!apiKeyId) return false

		const dmsKeyId = env.DMS_INTEGRATION_KEY_ID?.trim()
		if (dmsKeyId && apiKeyId !== dmsKeyId) return false

		const [key] = await db
			.select({
				scopes: integrationApiKeys.scopes,
				revokedAt: integrationApiKeys.revokedAt,
				expiresAt: integrationApiKeys.expiresAt,
			})
			.from(integrationApiKeys)
			.where(eq(integrationApiKeys.id, apiKeyId))
			.limit(1)
		return Boolean(
			key &&
			!key.revokedAt &&
			(!key.expiresAt || key.expiresAt.getTime() > Date.now()) &&
			(key.scopes ?? []).includes(INTEGRATION_NOTARIZATION_SCOPE)
		)
	}

	private async attempt(body: string, attempt: number): Promise<AttemptResult> {
		const url = `${env.DMS_API_BASE_URL!.trim().replace(/\/$/, "")}/integrations/users`
		try {
			const res = await fetch(url, {
				method: "POST",
				headers: {
					"authorization": `Bearer ${env.DMS_API_KEY!.trim()}`,
					"content-type": "application/json",
					"user-agent": "QLegal-UserProvisioning/1.0",
				},
				body,
				signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
				redirect: "manual",
			})
			const text = await res.text().catch(() => "")

			if (res.status === 201 || res.status === 200) {
				let dmsUserId: string | undefined
				try {
					const parsed = JSON.parse(text) as { id?: unknown }
					if (typeof parsed.id === "string") dmsUserId = parsed.id
				} catch {
					// DMS returned success without JSON; keep the status.
				}
				return { status: "succeeded", statusCode: res.status, dmsUserId }
			}
			if (res.status === 409) {
				return { status: "conflict", statusCode: 409, error: truncate(text) }
			}
			if (res.status === 429 || res.status === 503 || res.status >= 500) {
				return {
					status: "retry",
					statusCode: res.status,
					error: truncate(text),
					retryAfterMs: parseRetryAfterMs(res.headers.get("retry-after"), attempt),
				}
			}
			return { status: "failed", statusCode: res.status, error: truncate(text) }
		} catch (error) {
			return {
				status: "retry",
				statusCode: null,
				error: truncate(error instanceof Error ? error.message : String(error)),
				retryAfterMs: parseRetryAfterMs(null, attempt),
			}
		}
	}

	private async record(
		userId: string,
		result: {
			status: ProvisioningStatus
			statusCode: number | null
			dmsUserId?: string
			error?: string
		}
	): Promise<void> {
		const now = new Date()
		const values = {
			status: result.status,
			dmsUserId: result.dmsUserId ?? null,
			lastStatusCode: result.statusCode,
			lastError: result.status === "succeeded" ? null : (result.error ?? null),
			updatedAt: now,
		}
		await db
			.insert(dmsUserProvisioning)
			.values({ userId, ...values, createdAt: now })
			.onConflictDoUpdate({ target: dmsUserProvisioning.userId, set: values })
	}
}
