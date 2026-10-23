import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, eq, isNull } from "drizzle-orm"

import type { EsnappedAccountStatus } from "@repo/contracts"
import { enpProfiles, esnappedAccounts } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import {
	decryptEnvelopeString,
	encryptEnvelopeString,
} from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"
import { EsnappedApiError } from "@/services/esnapped/esnapped-errors"
import { EsnappedCredentialsCheckError } from "@/services/esnapped/esnapped-invoices"
import type { EsnappedCredentials } from "@/services/esnapped/esnapped.client"
import { EsnappedService } from "@/services/esnapped/esnapped.service"

type EsnappedAccountRow = typeof esnappedAccounts.$inferSelect

const CONNECT_WINDOW_MS = 10 * 60 * 1000
const CONNECT_MAX_ATTEMPTS = 5
const LAST_ERROR_MAX = 500

export const ESNAPPED_NOT_CONNECTED_MESSAGE =
	"Add your e-Snapped credentials in your Profile before sending quotes."

/** `ab***@example.com` / `ab***` — enough to recognise the login without exposing it. */
export function maskEsnappedUsername(username: string): string {
	const value = username.trim()
	const at = value.indexOf("@")
	const local = at > 0 ? value.slice(0, at) : value
	const domain = at > 0 ? value.slice(at) : ""
	return `${local.slice(0, 2)}***${domain}`
}

@Injectable()
export class EsnappedAccountsService {
	private readonly log = new Logger(EsnappedAccountsService.name)
	private readonly connectAttempts = new Map<string, number[]>()

	constructor(private readonly esnapped: EsnappedService) {}

	async forEnp(enpUserId: string): Promise<EsnappedAccountRow | null> {
		const [row] = await db
			.select()
			.from(esnappedAccounts)
			.where(and(eq(esnappedAccounts.enpUserId, enpUserId), isNull(esnappedAccounts.deletedAt)))
			.limit(1)
		return row ?? null
	}

	/** Decrypted credentials for an account id (any status); null when missing or unreadable. */
	async credentialsFor(accountId: string): Promise<EsnappedCredentials | null> {
		const row = await this.accountById(accountId)
		return row ? this.decrypt(row) : null
	}

	/**
	 * Credentials for invoice status polling. Null when the account is missing,
	 * disconnected, or marked invalid after e-Snapped rejected the login or signature.
	 */
	async connectedCredentialsFor(accountId: string): Promise<EsnappedCredentials | null> {
		const row = await this.accountById(accountId)
		if (!row || row.status !== "connected") return null
		return this.decrypt(row)
	}

	/** Connected account + credentials for the quoting ENP, or null when not usable. */
	async connectedCredentialsForEnp(
		enpUserId: string
	): Promise<{ account: EsnappedAccountRow; creds: EsnappedCredentials } | null> {
		const account = await this.forEnp(enpUserId)
		if (!account || account.status !== "connected") return null
		const creds = this.decrypt(account)
		return creds ? { account, creds } : null
	}

	async isReadyForQuote(enpUserId: string): Promise<boolean> {
		return (await this.connectedCredentialsForEnp(enpUserId)) !== null
	}

	async status(enpUserId: string): Promise<EsnappedAccountStatus> {
		const account = await this.forEnp(enpUserId)
		if (!account) {
			return {
				enabled: this.esnapped.isEnabled(),
				status: "none",
				username: null,
				verifiedAt: null,
				lastError: null,
			}
		}
		return {
			enabled: this.esnapped.isEnabled(),
			status: account.status,
			username: maskEsnappedUsername(account.username),
			verifiedAt: account.verifiedAt?.toISOString() ?? null,
			lastError: account.status === "invalid" ? account.lastError : null,
		}
	}

	/**
	 * Verify (auth + one signed read) and save the ENP's e-Snapped login. Secrets are
	 * envelope-encrypted and never returned.
	 */
	async connect(
		enpUserId: string,
		input: { username: string; password: string; hmacSecret: string }
	): Promise<EsnappedAccountStatus> {
		await this.assertEnp(enpUserId)
		if (!this.esnapped.isConfigured()) {
			throw new ORPCError("PRECONDITION_FAILED", {
				message: "e-Snapped is not configured on this server.",
			})
		}
		this.consumeConnectAttempt(enpUserId)

		const username = input.username.trim()
		const password = input.password
		const hmacSecret = input.hmacSecret.trim()
		const existing = await this.forEnp(enpUserId)
		const creds: EsnappedCredentials = {
			accountId: existing?.id ?? `pending:${enpUserId}`,
			username,
			password,
			hmacSecret,
		}

		this.esnapped.forgetToken(creds.accountId)
		try {
			await this.esnapped.verifyCredentials(creds)
		} catch (e) {
			throw this.toConnectError(e)
		} finally {
			this.esnapped.forgetToken(creds.accountId)
		}

		const now = new Date()
		const values = {
			username,
			passwordEncrypted: encryptEnvelopeString(password, env.DATA_ENCRYPTION_KEY),
			hmacSecretEncrypted: encryptEnvelopeString(hmacSecret, env.DATA_ENCRYPTION_KEY),
			status: "connected" as const,
			verifiedAt: now,
			lastError: null,
			updatedAt: now,
		}
		if (existing) {
			await db.update(esnappedAccounts).set(values).where(eq(esnappedAccounts.id, existing.id))
		} else {
			await db.insert(esnappedAccounts).values({ enpUserId, ...values, createdAt: now })
		}
		this.log.log(`e-Snapped account connected enp=${enpUserId} user=${maskEsnappedUsername(username)}`)
		return this.status(enpUserId)
	}

	/** Re-run the credential check on the stored login. */
	async reverify(enpUserId: string): Promise<EsnappedAccountStatus> {
		const account = await this.forEnp(enpUserId)
		if (!account) throw new ORPCError("NOT_FOUND", { message: "No e-Snapped account saved." })
		const creds = this.decrypt(account)
		if (!creds) {
			await this.markInvalid(account.id, "Stored credentials could not be decrypted")
			return this.status(enpUserId)
		}
		this.consumeConnectAttempt(enpUserId)
		this.esnapped.forgetToken(account.id)
		try {
			await this.esnapped.verifyCredentials(creds)
		} catch (e) {
			const err = this.toConnectError(e)
			if (e instanceof EsnappedCredentialsCheckError && e.rejected) {
				await this.markInvalid(account.id, err.message)
				return this.status(enpUserId)
			}
			throw err
		}
		const now = new Date()
		await db
			.update(esnappedAccounts)
			.set({ status: "connected", verifiedAt: now, lastError: null, updatedAt: now })
			.where(eq(esnappedAccounts.id, account.id))
		return this.status(enpUserId)
	}

	async disconnect(enpUserId: string): Promise<EsnappedAccountStatus> {
		const account = await this.forEnp(enpUserId)
		if (account) {
			const now = new Date()
			await db
				.update(esnappedAccounts)
				.set({ deletedAt: now, updatedAt: now })
				.where(eq(esnappedAccounts.id, account.id))
			this.esnapped.forgetToken(account.id)
			this.log.log(`e-Snapped account disconnected enp=${enpUserId}`)
		}
		return this.status(enpUserId)
	}

	async markInvalid(accountId: string, reason: string): Promise<void> {
		const now = new Date()
		await db
			.update(esnappedAccounts)
			.set({ status: "invalid", lastError: reason.slice(0, LAST_ERROR_MAX), updatedAt: now })
			.where(eq(esnappedAccounts.id, accountId))
		this.esnapped.forgetToken(accountId)
		this.log.warn(`e-Snapped account marked invalid id=${accountId}: ${reason}`)
	}

	/** Mark the account invalid when e-Snapped rejected its login or signature. */
	async noteRequestFailure(accountId: string, e: unknown): Promise<void> {
		if (e instanceof EsnappedApiError && e.credentialsRejected) {
			await this.markInvalid(accountId, e.message)
		}
	}

	private async accountById(accountId: string): Promise<EsnappedAccountRow | null> {
		const [row] = await db
			.select()
			.from(esnappedAccounts)
			.where(and(eq(esnappedAccounts.id, accountId), isNull(esnappedAccounts.deletedAt)))
			.limit(1)
		return row ?? null
	}

	private decrypt(row: EsnappedAccountRow): EsnappedCredentials | null {
		try {
			return {
				accountId: row.id,
				username: row.username,
				password: decryptEnvelopeString(row.passwordEncrypted, env.DATA_ENCRYPTION_KEY),
				hmacSecret: decryptEnvelopeString(row.hmacSecretEncrypted, env.DATA_ENCRYPTION_KEY),
			}
		} catch (e) {
			this.log.warn(
				`Failed to decrypt e-Snapped credentials id=${row.id}: ${e instanceof Error ? e.message : String(e)}`
			)
			return null
		}
	}

	private async assertEnp(userId: string): Promise<void> {
		const [enp] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", { message: "Only notaries can connect an e-Snapped account." })
		}
	}

	private consumeConnectAttempt(userId: string): void {
		const now = Date.now()
		const recent = (this.connectAttempts.get(userId) ?? []).filter(t => now - t < CONNECT_WINDOW_MS)
		if (recent.length >= CONNECT_MAX_ATTEMPTS) {
			throw new ORPCError("TOO_MANY_REQUESTS", {
				message: "Too many attempts. Try again in a few minutes.",
			})
		}
		recent.push(now)
		this.connectAttempts.set(userId, recent)
	}

	private toConnectError(e: unknown): ORPCError<string, unknown> {
		if (e instanceof EsnappedCredentialsCheckError && e.rejected) {
			return new ORPCError("BAD_REQUEST", {
				message:
					e.stage === "login"
						? "e-Snapped rejected the username or password."
						: "e-Snapped rejected the HMAC secret.",
			})
		}
		const cause = e instanceof EsnappedCredentialsCheckError ? e.cause : e
		this.log.warn(
			`e-Snapped credential check failed: ${cause instanceof Error ? cause.message : String(cause)}`
		)
		return new ORPCError("BAD_GATEWAY", {
			message: "Could not reach e-Snapped to check these credentials. Try again shortly.",
		})
	}
}
