import { Injectable, Logger } from "@nestjs/common"
import { eq } from "drizzle-orm"

import type { AuthEmailSignUpPayload, AuthGoogleSignUpPayload } from "@repo/auth"
import { dmsUserProvisioning } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

const REQUEST_TIMEOUT_MS = 15_000
const MAX_ATTEMPTS = 3
const MAX_RETRY_DELAY_MS = 30_000
/** DMS `qlegalUserId` rule: starts with a letter/digit; letters, digits, `.`, `_`, `:`, `@`, `-`. */
const DMS_EXTERNAL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,127}$/
type ProvisioningStatus = "succeeded" | "conflict" | "failed"

interface AttemptResult {
	status: ProvisioningStatus | "retry"
	statusCode: number | null
	dmsUserId?: string
	error?: string
	retryAfterMs?: number
}

function parseRetryAfterMs(header: string | null, attempt: number): number {
	const seconds = header ? Number(header) : Number.NaN
	const ms = Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 2 ** attempt * 1000
	return Math.min(ms, MAX_RETRY_DELAY_MS)
}

function sleep(ms: number): Promise<void> {
	if (ms <= 0) return Promise.resolve()
	return new Promise(resolve => {
		const timer = setTimeout(resolve, ms)
		timer.unref?.()
	})
}

export function dmsProvisioningConfigured(): boolean {
	return Boolean(env.DMS_API_BASE_URL?.trim() && env.DMS_API_KEY?.trim())
}

/**
 * Creates a DMS account for a new QLegal password or Google user. Credentials live in memory during this call; failures
 * are recorded, not retried later.
 */
@Injectable()
export class DmsUserProvisioningService {
	private readonly logger = new Logger(DmsUserProvisioningService.name)

	async provisionOnSignUp(
		payload: AuthEmailSignUpPayload | AuthGoogleSignUpPayload
	): Promise<void> {
		const { user } = payload
		if (!dmsProvisioningConfigured()) {
			this.logger.warn(`DMS provisioning skipped for user ${user.id}: integration not configured`)
			return
		}

		const [existing] = await db
			.select({ userId: dmsUserProvisioning.userId, status: dmsUserProvisioning.status })
			.from(dmsUserProvisioning)
			.where(eq(dmsUserProvisioning.userId, user.id))
			.limit(1)
		if (existing && !("googleIdToken" in payload && existing.status === "failed")) {
			this.logger.log(
				`DMS provisioning skipped for user ${user.id}: existing status ${existing.status}`
			)
			return
		}
		this.logger.log(
			`Starting DMS ${"googleIdToken" in payload ? "Google" : "password"} provisioning for user ${user.id}`
		)

		if (!DMS_EXTERNAL_ID_PATTERN.test(user.id)) {
			await this.record(user.id, {
				status: "failed",
				statusCode: null,
				error: "User id not accepted by DMS",
			})
			return
		}
		if ("password" in payload && (payload.password.length < 8 || payload.password.length > 128)) {
			await this.record(user.id, {
				status: "failed",
				statusCode: null,
				error: "Password length outside DMS limits (8–128)",
			})
			return
		}

		if ("googleIdToken" in payload && !payload.googleIdToken.trim()) {
			await this.record(user.id, {
				status: "failed",
				statusCode: null,
				error: "Google ID token is missing",
			})
			return
		}

		const name = user.name.trim().slice(0, 120)
		const body = JSON.stringify({
			qlegalUserId: user.id,
			email: user.email,
			...("googleIdToken" in payload
				? { authProvider: "google", googleIdToken: payload.googleIdToken }
				: { password: payload.password }),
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

	private async attempt(body: string, attempt: number): Promise<AttemptResult> {
		const url = `${env.DMS_API_BASE_URL!.trim().replace(/\/$/, "")}/integrations/users`
		const controller = new AbortController()
		const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
		timeout.unref?.()
		try {
			const res = await fetch(url, {
				method: "POST",
				headers: {
					"authorization": `Bearer ${env.DMS_API_KEY!.trim()}`,
					"content-type": "application/json",
					"user-agent": "QLegal-UserProvisioning/1.0",
				},
				body,
				signal: controller.signal,
				redirect: "manual",
			})
			const text = await res.text().catch(() => "")
			if (
				res.status === 400 &&
				text.includes("Unrecognized keys") &&
				text.includes("googleIdToken")
			) {
				return {
					status: "failed",
					statusCode: 400,
					error:
						"DMS deployment does not support Google provisioning; deploy the updated DMS integrations API",
				}
			}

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
				return { status: "conflict", statusCode: 409, error: `DMS returned HTTP ${res.status}` }
			}
			if (res.status === 429 || res.status === 503 || res.status >= 500) {
				return {
					status: "retry",
					statusCode: res.status,
					error: `DMS returned HTTP ${res.status}`,
					retryAfterMs: parseRetryAfterMs(res.headers.get("retry-after"), attempt),
				}
			}
			return { status: "failed", statusCode: res.status, error: `DMS returned HTTP ${res.status}` }
		} catch {
			return {
				status: "retry",
				statusCode: null,
				error: "DMS request failed or timed out",
				retryAfterMs: parseRetryAfterMs(null, attempt),
			}
		} finally {
			clearTimeout(timeout)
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
