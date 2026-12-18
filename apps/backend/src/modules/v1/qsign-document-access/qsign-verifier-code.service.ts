import {
	GoneException,
	HttpException,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
	ServiceUnavailableException,
} from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { and, desc, eq, isNull, lt, sql } from "drizzle-orm"
import type { Request } from "express"

import type {
	RequestVerifierCodeInput,
	VerifierCodeRequestResult,
	VerifierCodeVerifyResult,
} from "@repo/contracts"
import { qsignVerificationCodeRequests, quicksignProjects } from "@repo/db/schema"
import { formatVerificationCode } from "@repo/notarial-pdf"

import {
	buildDocumentViewedEmail,
	buildVerifierCodeEmail,
} from "@/services/email/document-verification-emails"
import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"
import { getClientIp } from "@/common/http/client-ip"
import { rethrowOrpcAsHttpException } from "@/common/orpc/http-exception-to-orpc"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"

import { mintDocumentAccessToken } from "./lib/document-access-token"
import {
	findQsignDocumentAccessByCode,
	qsignDocumentVerifyUrl,
	type QsignDocumentAccessRow,
} from "./lib/qsign-document-access.lookup"
import { qsignPrincipalEmails } from "./lib/qsign-document-party"
import {
	recordQsignVerificationEvent,
	type QsignVerificationChannel,
	type QsignVerifierIdentity,
} from "./lib/record-qsign-verification-event"
import { isVerificationSessionId, mintVerificationSessionId } from "./lib/verification-session-id"
import {
	generateVerifierCode,
	hashVerifierCode,
	maskVerifierEmail,
	VERIFIER_CODE_MAX_ATTEMPTS,
	VERIFIER_CODE_RESEND_COOLDOWN_MS,
	VERIFIER_CODE_TTL_MS,
	verifierCodeMatches,
	verifierEmailKey,
} from "./lib/verifier-email-code"
import { declaredVerifierIdentity } from "./lib/verifier-identity"
import { assertVerifierPathOpen } from "./lib/verifier-view-gate"

type CodeRequestRow = typeof qsignVerificationCodeRequests.$inferSelect

type Limit = { limit: number; windowMs: number }

const HOUR = 60 * 60 * 1000
/** Code sends (first send and resends) per client IP. */
const SENDS_PER_IP: Limit = { limit: 10, windowMs: HOUR }
/** Code sends per verifier email address, across documents. */
const SENDS_PER_EMAIL: Limit = { limit: 5, windowMs: HOUR }
/** Code sends per document, across verifiers. */
const SENDS_PER_DOCUMENT: Limit = { limit: 30, windowMs: HOUR }
/** Code entries per client IP (the per-code cap of 5 is enforced in the database). */
const VERIFIES_PER_IP: Limit = { limit: 30, windowMs: 15 * 60 * 1000 }

const NOT_FOUND = "No sealed document matches this code."
const REQUEST_NOT_FOUND = "This code request was not found. Start again from View document."
const SEND_FAILED = "We could not send the code right now. Try again in a few minutes."

function httpError(status: number, code: string, message: string, extra?: object) {
	return new HttpException({ message, error: { code, message, ...extra } }, status)
}

function identityOf(row: CodeRequestRow): QsignVerifierIdentity {
	return {
		type: row.verifierType,
		name: row.verifierName,
		email: row.verifierEmail,
		details: row.verifierIdentity ?? null,
	}
}

/**
 * Tier 2 of the SC "Uniform Verification - Electronically Notarized Document" flow (QR
 * Verification V3): a verifier who is not a party declares who they are, receives a 6-digit
 * code by email (5 minutes, 5 tries, hash only), and a correct code mints a short-lived token
 * that opens the sealed PDF only. The principal's view setting is re-checked at send,
 * verify and every read; the principal(s) are emailed when a verifier first gets in.
 * Every step is logged in `qsign_verification_events` under the Tier 1 session id.
 */
@Injectable()
export class QsignVerifierCodeService {
	private readonly log = new Logger(QsignVerifierCodeService.name)

	constructor(
		private readonly rateLimit: SlidingWindowRateLimitService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter
	) {}

	private async limit(key: string, params: Limit, message: string) {
		try {
			await this.rateLimit.check(key, { ...params, message })
		} catch (error) {
			rethrowOrpcAsHttpException(error)
		}
	}

	private async requireAccess(rawCode: string): Promise<QsignDocumentAccessRow> {
		const access = await findQsignDocumentAccessByCode(rawCode)
		if (!access) throw new NotFoundException(NOT_FOUND)
		return access
	}

	private async requireRequest(access: QsignDocumentAccessRow, requestId: string) {
		const [row] = await db
			.select()
			.from(qsignVerificationCodeRequests)
			.where(
				and(
					eq(qsignVerificationCodeRequests.id, requestId.slice(0, 64)),
					eq(qsignVerificationCodeRequests.accessId, access.id)
				)
			)
			.limit(1)
		if (!row) throw new NotFoundException(REQUEST_NOT_FOUND)
		return row
	}

	private async sendIpLimit(req: Request) {
		await this.limit(
			`verifier-code-send-ip:${getClientIp(req)}`,
			SENDS_PER_IP,
			"Too many code requests from this address. Try again later."
		)
	}

	private async sendLimits(access: QsignDocumentAccessRow, email: string) {
		await this.limit(
			`verifier-code-send-email:${verifierEmailKey(email)}`,
			SENDS_PER_EMAIL,
			"Too many codes were sent to this email. Try again later."
		)
		await this.limit(
			`verifier-code-send-doc:${access.id}`,
			SENDS_PER_DOCUMENT,
			"Too many code requests for this document. Try again later."
		)
	}

	private cooldown(lastSentAt: Date, now: Date) {
		const availableAt = lastSentAt.getTime() + VERIFIER_CODE_RESEND_COOLDOWN_MS
		if (availableAt <= now.getTime()) return
		const seconds = Math.ceil((availableAt - now.getTime()) / 1000)
		throw httpError(
			429,
			"RESEND_COOLDOWN",
			`Please wait ${seconds} seconds before asking for another code.`,
			{ resendAvailableAt: new Date(availableAt).toISOString() }
		)
	}

	private async documentTitle(access: QsignDocumentAccessRow): Promise<string> {
		const [project] = await db
			.select({ title: quicksignProjects.title })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, access.primaryQuicksignProjectId))
			.limit(1)
		return project?.title?.trim() || "Notarized document"
	}

	private async mailCode(access: QsignDocumentAccessRow, row: CodeRequestRow, code: string) {
		const mail = buildVerifierCodeEmail({
			code,
			verifierName: row.verifierName,
			documentTitle: await this.documentTitle(access),
			verificationCode: formatVerificationCode(access.verificationCode),
			verificationSessionId: row.sessionId,
			expiresAt: row.expiresAt,
			verifyUrl: qsignDocumentVerifyUrl(access.verificationCode),
		})
		await this.email.sendDocumentVerificationNotice(row.verifierEmail, mail)
	}

	private result(row: CodeRequestRow): VerifierCodeRequestResult {
		return {
			requestId: row.id,
			verificationSessionId: row.sessionId,
			maskedEmail: maskVerifierEmail(row.verifierEmail),
			expiresAt: row.expiresAt.toISOString(),
			resendAvailableAt: new Date(
				row.lastSentAt.getTime() + VERIFIER_CODE_RESEND_COOLDOWN_MS
			).toISOString(),
		}
	}

	async requestCode(
		rawCode: string,
		input: RequestVerifierCodeInput,
		req: Request,
		channel: QsignVerificationChannel
	): Promise<VerifierCodeRequestResult> {
		await this.sendIpLimit(req)
		const access = await this.requireAccess(rawCode)
		const now = new Date()
		const sessionId = isVerificationSessionId(input.verificationSessionId)
			? input.verificationSessionId
			: mintVerificationSessionId(now)
		// The "Verify Your Identity" form (type, organization / agency, name parts, email,
		// confirmation): validated again here, stored on the request and on every event.
		const verifier = declaredVerifierIdentity(input, now)
		await assertVerifierPathOpen({ access, sessionId, channel, req, verifier, step: "send", now })

		const [latest] = await db
			.select({ lastSentAt: qsignVerificationCodeRequests.lastSentAt })
			.from(qsignVerificationCodeRequests)
			.where(
				and(
					eq(qsignVerificationCodeRequests.accessId, access.id),
					eq(qsignVerificationCodeRequests.verifierEmail, verifier.email)
				)
			)
			.orderBy(desc(qsignVerificationCodeRequests.lastSentAt))
			.limit(1)
		if (latest) this.cooldown(latest.lastSentAt, now)
		await this.sendLimits(access, verifier.email)

		const id = randomUUID()
		const code = generateVerifierCode()
		const [row] = await db
			.insert(qsignVerificationCodeRequests)
			.values({
				id,
				sessionId,
				accessId: access.id,
				verifierType: verifier.type,
				verifierName: verifier.name,
				verifierEmail: verifier.email,
				verifierIdentity: verifier.details,
				attestedAt: now,
				codeHash: hashVerifierCode(id, code),
				attempts: 0,
				sendCount: 1,
				lastSentAt: now,
				expiresAt: new Date(now.getTime() + VERIFIER_CODE_TTL_MS),
				createdAt: now,
			})
			.returning()
		if (!row) throw new ServiceUnavailableException(SEND_FAILED)

		try {
			await this.mailCode(access, row, code)
		} catch (error) {
			this.log.warn(
				`Could not email the verifier code for request ${id}: ${error instanceof Error ? error.message.slice(0, 200) : "unknown"}`
			)
			await db
				.delete(qsignVerificationCodeRequests)
				.where(eq(qsignVerificationCodeRequests.id, id))
				.catch(() => undefined)
			throw new ServiceUnavailableException(SEND_FAILED)
		}
		await recordQsignVerificationEvent({
			sessionId,
			access,
			scannedCode: access.verificationCode,
			event: "code_sent",
			channel,
			req,
			verifier,
			metadata: { requestId: id, sendCount: 1, attested: true },
			now,
		})
		return this.result(row)
	}

	async resendCode(
		rawCode: string,
		requestId: string,
		req: Request,
		channel: QsignVerificationChannel
	): Promise<VerifierCodeRequestResult> {
		await this.sendIpLimit(req)
		const access = await this.requireAccess(rawCode)
		const existing = await this.requireRequest(access, requestId)
		const now = new Date()
		const verifier = identityOf(existing)
		await assertVerifierPathOpen({
			access,
			sessionId: existing.sessionId,
			channel,
			req,
			verifier,
			step: "resend",
			requestId: existing.id,
			now,
		})
		this.cooldown(existing.lastSentAt, now)
		await this.sendLimits(access, existing.verifierEmail)

		const code = generateVerifierCode()
		const [updated] = await db
			.update(qsignVerificationCodeRequests)
			.set({
				codeHash: hashVerifierCode(existing.id, code),
				attempts: 0,
				sendCount: sql`${qsignVerificationCodeRequests.sendCount} + 1`,
				lastSentAt: now,
				expiresAt: new Date(now.getTime() + VERIFIER_CODE_TTL_MS),
			})
			.where(
				and(
					eq(qsignVerificationCodeRequests.id, existing.id),
					// Two resend clicks racing: only one wins the cooldown.
					lt(
						qsignVerificationCodeRequests.lastSentAt,
						new Date(now.getTime() - VERIFIER_CODE_RESEND_COOLDOWN_MS + 1)
					)
				)
			)
			.returning()
		if (!updated) {
			throw httpError(429, "RESEND_COOLDOWN", "A new code was just sent. Check your email.")
		}

		try {
			await this.mailCode(access, updated, code)
		} catch (error) {
			this.log.warn(
				`Could not email the verifier code for request ${existing.id}: ${error instanceof Error ? error.message.slice(0, 200) : "unknown"}`
			)
			throw new ServiceUnavailableException(SEND_FAILED)
		}
		await recordQsignVerificationEvent({
			sessionId: updated.sessionId,
			access,
			scannedCode: access.verificationCode,
			event: "code_sent",
			channel,
			req,
			verifier,
			metadata: { requestId: updated.id, sendCount: updated.sendCount, resend: true },
			now,
		})
		return this.result(updated)
	}

	async verifyCode(
		rawCode: string,
		requestId: string,
		code: string,
		req: Request,
		channel: QsignVerificationChannel
	): Promise<VerifierCodeVerifyResult> {
		await this.limit(
			`verifier-code-verify-ip:${getClientIp(req)}`,
			VERIFIES_PER_IP,
			"Too many code attempts from this address. Try again in 15 minutes."
		)
		const access = await this.requireAccess(rawCode)
		const row = await this.requireRequest(access, requestId)
		const now = new Date()
		const verifier = identityOf(row)
		await assertVerifierPathOpen({
			access,
			sessionId: row.sessionId,
			channel,
			req,
			verifier,
			step: "verify",
			requestId: row.id,
			now,
		})
		const logInvalid = (reason: string, attemptsLeft: number) =>
			recordQsignVerificationEvent({
				sessionId: row.sessionId,
				access,
				scannedCode: access.verificationCode,
				event: "code_invalid",
				channel,
				req,
				verifier,
				metadata: { requestId: row.id, reason, attemptsLeft },
				now,
			})

		if (row.expiresAt.getTime() <= now.getTime()) {
			await logInvalid("expired", 0)
			throw new GoneException({
				message: "This code has expired. Ask for a new one.",
				error: { code: "CODE_EXPIRED", message: "This code has expired. Ask for a new one." },
			})
		}
		if (row.attempts >= VERIFIER_CODE_MAX_ATTEMPTS) {
			await logInvalid("too_many_attempts", 0)
			throw httpError(
				429,
				"TOO_MANY_ATTEMPTS",
				"Too many wrong codes. Use Resend to get a new code."
			)
		}

		if (!verifierCodeMatches(row.id, code.trim(), row.codeHash)) {
			const [bumped] = await db
				.update(qsignVerificationCodeRequests)
				.set({ attempts: sql`${qsignVerificationCodeRequests.attempts} + 1` })
				.where(
					and(
						eq(qsignVerificationCodeRequests.id, row.id),
						lt(qsignVerificationCodeRequests.attempts, VERIFIER_CODE_MAX_ATTEMPTS)
					)
				)
				.returning({ attempts: qsignVerificationCodeRequests.attempts })
			const attemptsLeft = Math.max(
				0,
				VERIFIER_CODE_MAX_ATTEMPTS - (bumped?.attempts ?? VERIFIER_CODE_MAX_ATTEMPTS)
			)
			await logInvalid("wrong_code", attemptsLeft)
			const message =
				attemptsLeft > 0
					? `That code is not right. ${attemptsLeft} ${attemptsLeft === 1 ? "try" : "tries"} left.`
					: "Too many wrong codes. Use Resend to get a new code."
			throw httpError(
				attemptsLeft > 0 ? 401 : 429,
				attemptsLeft > 0 ? "WRONG_CODE" : "TOO_MANY_ATTEMPTS",
				message,
				{
					attemptsLeft,
				}
			)
		}

		await db
			.update(qsignVerificationCodeRequests)
			.set({ verifiedAt: now })
			.where(
				and(
					eq(qsignVerificationCodeRequests.id, row.id),
					isNull(qsignVerificationCodeRequests.verifiedAt)
				)
			)
		const { token, claims } = mintDocumentAccessToken({
			accessId: access.id,
			userId: req.qlegalSessionContext?.userId ?? null,
			verifier: {
				verificationSessionId: row.sessionId,
				requestId: row.id,
				email: row.verifierEmail,
				channel,
			},
			now,
		})
		await recordQsignVerificationEvent({
			sessionId: row.sessionId,
			access,
			scannedCode: access.verificationCode,
			event: "code_valid",
			channel,
			req,
			verifier,
			metadata: { requestId: row.id, tokenSessionId: claims.sessionId },
			now,
		})
		void this.notifyPrincipals(access, row, now)
		return {
			token,
			expiresAt: claims.expiresAt.toISOString(),
			verificationCode: formatVerificationCode(access.verificationCode),
			verificationSessionId: row.sessionId,
			verifierEmail: row.verifierEmail,
			verifierName: row.verifierName,
		}
	}

	/**
	 * Once per code request (the first correct code), email the principal(s) who viewed the
	 * document. Best-effort and off the request path: a mail failure never blocks the view.
	 */
	private async notifyPrincipals(
		access: QsignDocumentAccessRow,
		row: CodeRequestRow,
		viewedAt: Date
	): Promise<void> {
		try {
			const [claimed] = await db
				.update(qsignVerificationCodeRequests)
				.set({ principalNotifiedAt: viewedAt })
				.where(
					and(
						eq(qsignVerificationCodeRequests.id, row.id),
						isNull(qsignVerificationCodeRequests.principalNotifiedAt)
					)
				)
				.returning({ id: qsignVerificationCodeRequests.id })
			if (!claimed) return
			const recipients = await qsignPrincipalEmails(access)
			if (!recipients.length) return
			const mail = buildDocumentViewedEmail({
				documentTitle: await this.documentTitle(access),
				verificationCode: formatVerificationCode(access.verificationCode),
				verifierName: row.verifierName,
				verifierType: row.verifierType,
				verifierEmail: row.verifierEmail,
				verifierOrganization: row.verifierIdentity?.organizationName ?? null,
				viewedAt,
				verificationSessionId: row.sessionId,
			})
			const results = await Promise.allSettled(
				recipients.map(to => this.email.sendDocumentVerificationNotice(to, mail))
			)
			const failed = results.filter(result => result.status === "rejected").length
			if (failed) {
				this.log.warn(
					`Viewed notice for request ${row.id}: ${failed} of ${recipients.length} principal email(s) failed`
				)
			}
		} catch (error) {
			this.log.warn(
				`Viewed notice for request ${row.id} failed: ${error instanceof Error ? error.message.slice(0, 200) : "unknown"}`
			)
		}
	}
}
