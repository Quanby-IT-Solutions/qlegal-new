import { Injectable, Logger } from "@nestjs/common"
import { eq, sql } from "drizzle-orm"

import { getAuth } from "@repo/auth"
import { users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * What ONB-5 needs to know about an address, and nothing more.
 *
 * `already_registered` is an **outcome**, not an error: ONB-5 AC 3 routes it to sign-in with
 * the address pre-filled — "never a bare error" — so it must arrive as a 200 the client can
 * branch on, not as a 409 the shell would render as a failure.
 */
export type RegistrationStatus = "accepted" | "already_registered"

export type RegistrationResult = {
	status: RegistrationStatus
}

/**
 * A fixed-window counter, per key.
 *
 * **Ours rather than Better Auth's, deliberately.** Better Auth's limiter calls `getIp`,
 * which returns `null` when no `x-forwarded-for` header is present and `NODE_ENV` is neither
 * `development` nor `test` — and on `null` it returns without limiting anything. So the
 * limit protecting this route is inert wherever a proxy does not set that header, which is
 * exactly the deployment nobody checks. Verified by observation, not inference: seven
 * unheadered calls all returned 200, and the same seven with `x-forwarded-for` returned
 * `429` on the sixth (`WN-092`).
 *
 * This one reads the IP through the backend's own `getClientIp`, which resolves it from the
 * Express socket and does not depend on a header being set by someone else.
 *
 * **In-memory, so it is per-process.** Behind more than one instance the effective limit is
 * the configured one times the instance count. That is a real limitation and it is still far
 * better than the current state of no limit at all; a shared store is the follow-up
 * `WN-092` records.
 */
class FixedWindowLimiter {
	private readonly hits = new Map<string, { count: number; resetAt: number }>()

	constructor(
		private readonly max: number,
		private readonly windowMs: number
	) {}

	/** Records an attempt. `false` means the caller is over the limit. */
	allow(key: string, now: number): boolean {
		const entry = this.hits.get(key)
		if (!entry || now >= entry.resetAt) {
			// Swept on write rather than on a timer: a timer keeps the process awake and a
			// map that is only ever added to is a slow leak.
			if (this.hits.size > 10_000) {
				for (const [k, v] of this.hits) if (now >= v.resetAt) this.hits.delete(k)
			}
			this.hits.set(key, { count: 1, resetAt: now + this.windowMs })
			return true
		}
		if (entry.count >= this.max) return false
		entry.count += 1
		return true
	}
}

const WINDOW_MS = 60_000

/** Per address: stops one inbox being flooded from a pool of addresses. */
const PER_EMAIL_MAX = 3

/** Per caller: stops one caller enumerating or spraying many addresses. */
const PER_IP_MAX = 10

/**
 * The one plugin endpoint this service calls.
 *
 * **Cast because `createAuth` declares `ReturnType<typeof betterAuth>`**, which is the base
 * API and therefore hides every plugin endpoint — `bearer`'s included. Widening that
 * signature to the inferred type would ripple through the backend, so this follows the
 * pattern `utils/openapi.ts` already uses for `generateOpenAPISchema`: narrow the cast to
 * the single call site and check at runtime.
 *
 * **The guard is the point.** If `emailOTP` is ever dropped from the auth config, this
 * throws and the operator log says why — rather than returning "accepted" to a user whose
 * code was never sent, which is the failure this whole ticket exists to remove.
 */
type SendVerificationOtpApi = {
	sendVerificationOTP?: (args: {
		body: { email: string; type: "sign-in" | "email-verification" | "forget-password" }
	}) => Promise<unknown>
}

async function sendVerificationOtp(email: string): Promise<void> {
	const api = getAuth().api as unknown as SendVerificationOtpApi
	if (typeof api.sendVerificationOTP !== "function") {
		throw new Error(
			"emailOTP plugin is not registered on the auth instance — onboarding cannot send a code"
		)
	}
	await api.sendVerificationOTP({ body: { email, type: "sign-in" } })
}

/**
 * BEN-6 — account creation for Annex A screen 5.
 *
 * Named for what it does rather than for the flow it belongs to: `OnboardingService` in this
 * same module is the Hyperverge identity pipeline (ONB-7..9), which is a different meaning of
 * "onboarding" and was here first.
 */
@Injectable()
export class AccountRegistrationService {
	private readonly log = new Logger(AccountRegistrationService.name)

	/**
	 * Normalises the way an account anchor must be normalised exactly once.
	 *
	 * The client normalises too (`EmailValidator.normalise`). That is not redundancy: the
	 * client's copy keeps what the user sees consistent, and this one is the only copy that
	 * is authoritative, because a client is something an attacker can replace.
	 */
	private static normalise(email: string): string {
		return email.trim().toLowerCase()
	}

	private async isRegistered(email: string): Promise<boolean> {
		const [row] = await db
			.select({ id: users.id })
			.from(users)
			// Compared case-insensitively at the column rather than trusting that every row
			// was written lowercased. Rows here predate this route, and an address that
			// fails to match becomes a **second account for the same person** — the exact
			// outcome ONB-5 exists to prevent.
			.where(eq(sql`lower(${users.email})`, email))
			.limit(1)
		return row !== undefined
	}

	/**
	 * Begins onboarding for an address.
	 *
	 * **The code is sent in both cases, and that is deliberate.** A returning user who
	 * reinstalled reaches this screen too, and the address they typed is the one they want.
	 * Sending only to new addresses would also make the response *time* disclose whether an
	 * account exists — a second, quieter oracle on top of the answer ONB-5 AC 3 already
	 * requires this route to give in words.
	 */
	private readonly perEmail = new FixedWindowLimiter(PER_EMAIL_MAX, WINDOW_MS)
	private readonly perIp = new FixedWindowLimiter(PER_IP_MAX, WINDOW_MS)

	async beginRegistration(opts: {
		email: string
		requestIp: string | null
	}): Promise<RegistrationResult> {
		const email = AccountRegistrationService.normalise(opts.email)
		const registered = await this.isRegistered(email)
		const now = Date.now()

		// **Checked before the send, and the status is still returned truthfully.** Throwing
		// here would turn a rate limit into an error on Annex A screen 5 for a user who did
		// nothing wrong — they may simply have tapped Continue twice. ONB-6 offers a resend,
		// so the honest behaviour is to answer the question and decline to send again.
		const withinLimits =
			this.perEmail.allow(`email:${email}`, now) &&
			this.perIp.allow(`ip:${opts.requestIp ?? 'unknown'}`, now)

		if (!withinLimits) {
			this.log.warn(`Onboarding OTP rate limit reached for ${email}`)
			return { status: registered ? 'already_registered' : 'accepted' }
		}

		try {
			await sendVerificationOtp(email)
		} catch (error) {
			// **Swallowed on purpose.** ONB-6 offers a resend, so a mail-provider outage
			// should not strand the user on screen 5 behind an error they cannot act on.
			// The operator gets the detail; the caller gets the status it asked for. The
			// code itself is never logged.
			this.log.error(
				`Onboarding OTP dispatch failed for ${email}: ${error instanceof Error ? error.message : String(error)}`
			)
		}

		return { status: registered ? "already_registered" : "accepted" }
	}
}
