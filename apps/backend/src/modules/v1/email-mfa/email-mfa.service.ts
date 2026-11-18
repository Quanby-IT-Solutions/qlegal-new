import { Inject, Injectable, Logger } from "@nestjs/common"
import { createHash, randomInt } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, gt, isNull, lt, sql } from "drizzle-orm"

import { notifyAuthenticatedAccess } from "@repo/auth"
import {
	invalidateEmailMfaPreferenceCache,
	isEmailMfaRequiredForUser,
} from "@repo/auth/mfa-requirement"
import { emailVerificationOtps, sessions, users } from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

const OTP_TTL_MS = 5 * 60_000
/**
 * How long a user must wait before an explicit resend sends another email.
 *
 * Deliberately much shorter than {@link OTP_TTL_MS}: tying the two together meant the resend
 * button stayed disabled for the code's whole lifetime, so a single undelivered email locked the
 * user out of sign-in for five minutes with no way to ask for another.
 */
const OTP_RESEND_COOLDOWN_MS = 60_000

/** T-008 §4A.2: Operations Admin needs a fresh code to turn two-step verification off. */
const MFA_DISABLE_STEP_UP_ROLES: ReadonlySet<string> = new Set(["maxwell"])
const MFA_DISABLE_STEP_UP_WINDOW_MS = 10 * 60_000
/** T-008 review: the 5th wrong step-up code invalidates the challenge; a new code is needed. */
export const STEP_UP_MAX_FAILED_ATTEMPTS = 5

function nowPlus(ms: number): Date {
	return new Date(Date.now() + ms)
}

function generateOtp(): string {
	return String(randomInt(0, 1_000_000)).padStart(6, "0")
}

function otpHash(userId: string, otp: string): string {
	const pepper = env.BETTER_AUTH_SECRET ?? ""
	return createHash("sha256").update(`${pepper}:mfa:${userId}:${otp}`, "utf8").digest("hex")
}

@Injectable()
export class EmailMfaService {
	private readonly log = new Logger(EmailMfaService.name)

	constructor(@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter) {}

	private async loadUser(userId: string) {
		const [row] = await db
			.select({
				id: users.id,
				name: users.name,
				email: users.email,
			})
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "User not found" })
		return row
	}

	private async loadSessionMfaState(sessionId: string) {
		const [row] = await db
			.select({
				mfaRequiredAt: sessions.mfaRequiredAt,
				mfaVerifiedAt: sessions.mfaVerifiedAt,
			})
			.from(sessions)
			.where(eq(sessions.id, sessionId))
			.limit(1)
		return row ?? null
	}

	/**
	 * Session MFA status, plus `adminAllowList` (T-008 review M4): read from the user's DB role on
	 * every call so the web proxy restricts the Operations Admin on every `/admin` request.
	 */
	async getStatus(opts: { userId: string; sessionId: string }) {
		const [status, adminAllowList] = await Promise.all([
			this.getMfaStatus(opts),
			this.loadAdminAllowList(opts.userId),
		])
		return { ...status, adminAllowList }
	}

	/** Operations Admin by the committed DB role (T-008 review M4). */
	private async loadAdminAllowList(userId: string): Promise<boolean> {
		const [account] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		return account?.platformRole === "maxwell"
	}

	private async getMfaStatus(opts: { userId: string; sessionId: string }) {
		const enabled = await isEmailMfaRequiredForUser(opts.userId)
		if (!enabled) {
			return {
				enabled: false as const,
				mfaVerified: true as const,
				expiresAt: null,
				resendAvailableAt: null,
			}
		}

		const session = await this.loadSessionMfaState(opts.sessionId)
		if (!session?.mfaRequiredAt || session.mfaVerifiedAt) {
			return {
				enabled: true as const,
				mfaVerified: true as const,
				expiresAt: null,
				resendAvailableAt: null,
			}
		}

		const now = new Date()
		const [latest] = await db
			.select()
			.from(emailVerificationOtps)
			.where(
				and(
					eq(emailVerificationOtps.userId, opts.userId),
					eq(emailVerificationOtps.purpose, "login_mfa"),
					eq(emailVerificationOtps.sessionId, opts.sessionId),
					isNull(emailVerificationOtps.consumedAt)
				)
			)
			.orderBy(desc(emailVerificationOtps.createdAt))
			.limit(1)

		if (!latest || now > latest.expiresAt) {
			return {
				enabled: true as const,
				mfaVerified: false as const,
				expiresAt: null,
				resendAvailableAt: null,
			}
		}

		return {
			enabled: true as const,
			mfaVerified: false as const,
			expiresAt: latest.expiresAt.toISOString(),
			resendAvailableAt: latest.resendAvailableAt.toISOString(),
		}
	}

	async requestOtp(opts: {
		userId: string
		sessionId: string
		requestIp: string | null
		/** Explicit user-initiated resend: issues a fresh code instead of reusing the active one. */
		resend?: boolean
	}) {
		if (!(await isEmailMfaRequiredForUser(opts.userId))) {
			return { expiresAt: new Date().toISOString(), resendAvailableAt: new Date().toISOString() }
		}

		const session = await this.loadSessionMfaState(opts.sessionId)
		if (!session?.mfaRequiredAt || session.mfaVerifiedAt) {
			return { expiresAt: new Date().toISOString(), resendAvailableAt: new Date().toISOString() }
		}

		return this.issueSessionOtp(opts, "login_mfa")
	}

	/**
	 * T-008 §4A: a code to confirm a two-step verification change on an already signed-in session
	 * (turn on, or the Operations Admin's step-up to turn it off). Always issued, whatever the
	 * stored preference; verifying it stamps `sessions.mfa_verified_at`.
	 */
	async requestStepUpOtp(opts: {
		userId: string
		sessionId: string
		requestIp: string | null
		resend?: boolean
	}) {
		return this.issueSessionOtp(opts, "mfa_step_up")
	}

	async verifyStepUpOtp(opts: { userId: string; sessionId: string; otp: string }) {
		const now = new Date()
		const [row] = await db
			.select()
			.from(emailVerificationOtps)
			.where(
				and(
					eq(emailVerificationOtps.userId, opts.userId),
					eq(emailVerificationOtps.purpose, "mfa_step_up"),
					eq(emailVerificationOtps.sessionId, opts.sessionId),
					isNull(emailVerificationOtps.consumedAt)
				)
			)
			.orderBy(desc(emailVerificationOtps.createdAt))
			.limit(1)
		const submitted = opts.otp.trim()
		const wrongOrExpired = () =>
			new ORPCError("BAD_REQUEST", {
				message: "That code is wrong or expired. Check the latest email or send a new code.",
			})
		if (!row || now > row.expiresAt) throw wrongOrExpired()
		if (!/^\d{6}$/.test(submitted) || otpHash(opts.userId, submitted) !== row.codeHash) {
			// Count the miss atomically and only below the cap (parallel guesses can't pass it); the
			// cap-th miss consumes the challenge.
			const [counted] = await db
				.update(emailVerificationOtps)
				.set({
					failedAttempts: sql`${emailVerificationOtps.failedAttempts} + 1`,
					consumedAt: sql`case when ${emailVerificationOtps.failedAttempts} + 1 >= ${STEP_UP_MAX_FAILED_ATTEMPTS} then ${now.toISOString()}::timestamp else ${emailVerificationOtps.consumedAt} end`,
					updatedAt: now,
				})
				.where(
					and(
						eq(emailVerificationOtps.id, row.id),
						isNull(emailVerificationOtps.consumedAt),
						lt(emailVerificationOtps.failedAttempts, STEP_UP_MAX_FAILED_ATTEMPTS)
					)
				)
				.returning({ failedAttempts: emailVerificationOtps.failedAttempts })
			if (!counted || counted.failedAttempts >= STEP_UP_MAX_FAILED_ATTEMPTS) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Too many wrong codes. Send a new code to try again.",
					data: { reason: "too_many_attempts" },
				})
			}
			throw wrongOrExpired()
		}
		// T-008 review LOW 1: claim this exact challenge only while it is still live (not consumed,
		// under the cap, unexpired); a parallel request that lost the race stamps nothing.
		const claimed = await db.transaction(async tx => {
			const [claim] = await tx
				.delete(emailVerificationOtps)
				.where(
					and(
						eq(emailVerificationOtps.id, row.id),
						isNull(emailVerificationOtps.consumedAt),
						lt(emailVerificationOtps.failedAttempts, STEP_UP_MAX_FAILED_ATTEMPTS),
						gt(emailVerificationOtps.expiresAt, now)
					)
				)
				.returning({ id: emailVerificationOtps.id })
			if (!claim) return false
			await tx
				.delete(emailVerificationOtps)
				.where(
					and(
						eq(emailVerificationOtps.userId, opts.userId),
						eq(emailVerificationOtps.purpose, "mfa_step_up"),
						eq(emailVerificationOtps.sessionId, opts.sessionId)
					)
				)
			await tx
				.update(sessions)
				.set({ mfaVerifiedAt: now, updatedAt: now })
				.where(and(eq(sessions.id, opts.sessionId), eq(sessions.userId, opts.userId)))
			return true
		})
		if (!claimed) throw wrongOrExpired()
		return { ok: true as const }
	}

	private async issueSessionOtp(
		opts: { userId: string; sessionId: string; requestIp: string | null; resend?: boolean },
		purpose: "login_mfa" | "mfa_step_up"
	) {
		const user = await this.loadUser(opts.userId)
		const now = new Date()

		const [latest] = await db
			.select()
			.from(emailVerificationOtps)
			.where(
				and(
					eq(emailVerificationOtps.userId, opts.userId),
					eq(emailVerificationOtps.purpose, purpose),
					eq(emailVerificationOtps.sessionId, opts.sessionId),
					isNull(emailVerificationOtps.consumedAt)
				)
			)
			.orderBy(desc(emailVerificationOtps.createdAt))
			.limit(1)

		if (latest && now <= latest.expiresAt) {
			// An implicit request (login, register, OAuth callback) reuses the live code so repeated
			// sign-in attempts do not send a burst of emails.
			if (!opts.resend) {
				return {
					expiresAt: latest.expiresAt.toISOString(),
					resendAvailableAt: latest.resendAvailableAt.toISOString(),
				}
			}
			// An explicit resend must actually deliver a new code, subject to the cooldown.
			if (now < latest.resendAvailableAt) {
				throw new ORPCError("TOO_MANY_REQUESTS", {
					message: "You can send a new code in a moment.",
				})
			}
			return this.resendOtp({ row: latest, user, now })
		}

		if (latest && now < latest.resendAvailableAt) {
			throw new ORPCError("TOO_MANY_REQUESTS", { message: "You can send a new code in a moment." })
		}

		const otp = generateOtp()
		const expiresAt = nowPlus(OTP_TTL_MS)
		const resendAvailableAt = nowPlus(OTP_RESEND_COOLDOWN_MS)

		const [inserted] = await db
			.insert(emailVerificationOtps)
			.values({
				userId: opts.userId,
				email: user.email,
				codeHash: otpHash(opts.userId, otp),
				expiresAt,
				consumedAt: null,
				lastSentAt: now,
				resendAvailableAt,
				sendCount: 1,
				requestIp: opts.requestIp,
				purpose,
				sessionId: opts.sessionId,
				createdAt: now,
				updatedAt: now,
			})
			.returning({ id: emailVerificationOtps.id })

		this.logDevOtp(opts, user.email, otp, expiresAt)

		try {
			await this.sendOtpEmail(user, otp)
		} catch (error) {
			const kept = this.keepOtpInDevelopment(error)
			if (kept) {
				return {
					expiresAt: expiresAt.toISOString(),
					resendAvailableAt: resendAvailableAt.toISOString(),
				}
			}
			if (inserted?.id) {
				await db.delete(emailVerificationOtps).where(eq(emailVerificationOtps.id, inserted.id))
			}
			throw error
		}

		return {
			expiresAt: expiresAt.toISOString(),
			resendAvailableAt: resendAvailableAt.toISOString(),
		}
	}

	/**
	 * Issue a fresh code on an existing challenge row and email it.
	 *
	 * The previous code stops working immediately. If the send fails the row is rolled back to its
	 * prior state, so the user is never left holding a code that was never delivered.
	 */
	private async resendOtp(args: {
		row: typeof emailVerificationOtps.$inferSelect
		user: { id: string; name: string | null; email: string }
		now: Date
	}) {
		const { row, user, now } = args
		const otp = generateOtp()
		const expiresAt = nowPlus(OTP_TTL_MS)
		const resendAvailableAt = nowPlus(OTP_RESEND_COOLDOWN_MS)

		await db
			.update(emailVerificationOtps)
			.set({
				codeHash: otpHash(row.userId, otp),
				expiresAt,
				lastSentAt: now,
				resendAvailableAt,
				sendCount: row.sendCount + 1,
				updatedAt: now,
			})
			.where(eq(emailVerificationOtps.id, row.id))

		this.logDevOtp(
			{ userId: row.userId, sessionId: row.sessionId ?? "" },
			user.email,
			otp,
			expiresAt
		)

		try {
			await this.sendOtpEmail(user, otp)
		} catch (error) {
			const kept = this.keepOtpInDevelopment(error)
			if (!kept) {
				// Restore the previous challenge so the already-delivered code (if any) still works.
				await db
					.update(emailVerificationOtps)
					.set({
						codeHash: row.codeHash,
						expiresAt: row.expiresAt,
						lastSentAt: row.lastSentAt,
						resendAvailableAt: row.resendAvailableAt,
						sendCount: row.sendCount,
						updatedAt: now,
					})
					.where(eq(emailVerificationOtps.id, row.id))
				throw error
			}
		}

		return {
			expiresAt: expiresAt.toISOString(),
			resendAvailableAt: resendAvailableAt.toISOString(),
		}
	}

	private async sendOtpEmail(
		user: { name: string | null; email: string },
		otp: string
	): Promise<void> {
		await this.email.sendTransactional(user.email, "login_mfa_otp", {
			otp,
			expiresMinutes: String(Math.round(OTP_TTL_MS / 60_000)),
			name: user.name ?? "",
		})
	}

	private logDevOtp(
		opts: { userId: string; sessionId: string },
		email: string,
		otp: string,
		expiresAt: Date
	): void {
		if (env.NODE_ENV !== "development") return
		this.log.log(
			`[dev-otp] purpose=login_mfa email=${email} userId=${opts.userId} sessionId=${opts.sessionId} otp=${otp} expiresAt=${expiresAt.toISOString()}`
		)
	}

	/**
	 * In development a send failure (no SMTP/Resend configured locally) must not discard the code —
	 * the `[dev-otp]` log line is the intended way in. Returns true when the OTP was kept.
	 */
	private keepOtpInDevelopment(error: unknown): boolean {
		if (env.NODE_ENV !== "development") return false
		const msg = error instanceof Error ? error.message : String(error)
		this.log.warn(
			`MFA email send failed in development; keeping OTP active — use [dev-otp] above. (${msg})`
		)
		return true
	}

	async verifyOtp(opts: { userId: string; sessionId: string; otp: string }) {
		if (!(await isEmailMfaRequiredForUser(opts.userId))) return { ok: true as const }

		const session = await this.loadSessionMfaState(opts.sessionId)
		if (!session?.mfaRequiredAt || session.mfaVerifiedAt) return { ok: true as const }

		const now = new Date()
		const [row] = await db
			.select()
			.from(emailVerificationOtps)
			.where(
				and(
					eq(emailVerificationOtps.userId, opts.userId),
					eq(emailVerificationOtps.purpose, "login_mfa"),
					eq(emailVerificationOtps.sessionId, opts.sessionId),
					isNull(emailVerificationOtps.consumedAt)
				)
			)
			.orderBy(desc(emailVerificationOtps.createdAt))
			.limit(1)

		if (!row) throw new ORPCError("BAD_REQUEST", { message: "No active OTP found." })
		if (now > row.expiresAt) throw new ORPCError("BAD_REQUEST", { message: "OTP has expired." })

		const submitted = opts.otp.trim()
		if (!/^\d{6}$/.test(submitted))
			throw new ORPCError("BAD_REQUEST", { message: "OTP must be 6 digits." })

		const expected = otpHash(opts.userId, submitted)
		if (expected !== row.codeHash)
			throw new ORPCError("BAD_REQUEST", { message: "Invalid OTP code." })

		await db.transaction(async tx => {
			// Clear the OTP so the next login session will generate a fresh one.
			await tx
				.delete(emailVerificationOtps)
				.where(
					and(
						eq(emailVerificationOtps.userId, opts.userId),
						eq(emailVerificationOtps.purpose, "login_mfa"),
						eq(emailVerificationOtps.sessionId, opts.sessionId)
					)
				)

			await tx
				.update(sessions)
				.set({ mfaVerifiedAt: now, updatedAt: now })
				.where(eq(sessions.id, opts.sessionId))
		})

		// Fire-and-forget: welcome email only after MFA (not at account create).
		void notifyAuthenticatedAccess(opts.userId)

		return { ok: true as const }
	}

	async getPreference(userId: string): Promise<{ enabled: boolean }> {
		return { enabled: await isEmailMfaRequiredForUser(userId) }
	}

	async setPreference(opts: {
		userId: string
		enabled: boolean
		sessionId?: string | null
	}): Promise<{ enabled: boolean }> {
		const now = new Date()
		if (!opts.enabled) {
			// T-008 review: keyed on the committed DB role, never a cached session/context role.
			const [account] = await db
				.select({ platformRole: users.platformRole })
				.from(users)
				.where(eq(users.id, opts.userId))
				.limit(1)
			if (account?.platformRole && MFA_DISABLE_STEP_UP_ROLES.has(account.platformRole)) {
				await this.assertRecentlyVerified(opts.userId, opts.sessionId ?? null, now)
			}
		}
		const [row] = await db
			.update(users)
			.set({ emailMfaEnabled: opts.enabled, updatedAt: now })
			.where(eq(users.id, opts.userId))
			.returning({ enabled: users.emailMfaEnabled })

		if (!row) throw new ORPCError("NOT_FOUND", { message: "User not found" })

		invalidateEmailMfaPreferenceCache(opts.userId)

		// If MFA was just disabled, clear any pending MFA challenge on this user's sessions.
		if (!opts.enabled) {
			await db
				.update(sessions)
				.set({ mfaRequiredAt: null, mfaVerifiedAt: now, updatedAt: now })
				.where(eq(sessions.userId, opts.userId))
		}

		this.log.log(
			`Email MFA preference set to ${opts.enabled ? "enabled" : "disabled"} for user ${opts.userId}`
		)
		return { enabled: row.enabled }
	}

	/**
	 * T-008 §4A.2: turning two-step verification off needs a code verified on this session in the
	 * last 10 minutes; otherwise PRECONDITION_FAILED `{ reason: "verify_first" }` and the UI asks
	 * for a code.
	 */
	private async assertRecentlyVerified(
		userId: string,
		sessionId: string | null,
		now: Date
	): Promise<void> {
		const verifyFirst = () =>
			new ORPCError("PRECONDITION_FAILED", {
				message: "Enter the code we emailed you to turn off two-step verification.",
				data: { reason: "verify_first" },
			})
		if (!sessionId) throw verifyFirst()
		const [row] = await db
			.select({ mfaVerifiedAt: sessions.mfaVerifiedAt })
			.from(sessions)
			.where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
			.limit(1)
		const verifiedAt = row?.mfaVerifiedAt?.getTime() ?? 0
		if (now.getTime() - verifiedAt > MFA_DISABLE_STEP_UP_WINDOW_MS) throw verifyFirst()
	}
}
