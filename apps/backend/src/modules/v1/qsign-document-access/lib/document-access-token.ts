import { createHmac, hkdfSync, randomUUID, timingSafeEqual } from "node:crypto"

import { env } from "@/config/env.config"

/** How long one correct password keeps the verification page open. */
export const DOCUMENT_ACCESS_TOKEN_TTL_MS = 30 * 60 * 1000

const TOKEN_VERSION = 1
const TOKEN_PREFIX = "qda1"

export type DocumentAccessTokenClaims = {
	/** `qsign_document_access.id`. */
	accessId: string
	/** Minted per unlock; every view on this token is logged under it. */
	sessionId: string
	/** Signed-in user at unlock, when there was one. */
	userId: string | null
	expiresAt: Date
}

type Payload = { v: number; aid: string; sid: string; uid: string | null; exp: number }

let derivedKey: Buffer | null = null

/**
 * HMAC key derived from BETTER_AUTH_SECRET with HKDF and a purpose label, so this token
 * can never be confused with (or forge) a Better Auth cookie or any other HMAC in the app.
 */
function signingKey(): Buffer {
	if (derivedKey) return derivedKey
	const secret = env.BETTER_AUTH_SECRET
	if (!secret?.trim()) throw new Error("BETTER_AUTH_SECRET is not configured")
	derivedKey = Buffer.from(
		hkdfSync("sha256", secret, "qlegal", "qsign-document-access-token/v1", 32)
	)
	return derivedKey
}

function sign(body: string): string {
	return createHmac("sha256", signingKey()).update(body).digest("base64url")
}

/** A short-lived, stateless bearer token for one document's verification page. */
export function mintDocumentAccessToken(input: {
	accessId: string
	userId: string | null
	now?: Date
}): { token: string; claims: DocumentAccessTokenClaims } {
	const now = input.now ?? new Date()
	const exp = now.getTime() + DOCUMENT_ACCESS_TOKEN_TTL_MS
	const payload: Payload = {
		v: TOKEN_VERSION,
		aid: input.accessId,
		sid: randomUUID(),
		uid: input.userId,
		exp,
	}
	const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
	return {
		token: `${TOKEN_PREFIX}.${body}.${sign(body)}`,
		claims: {
			accessId: payload.aid,
			sessionId: payload.sid,
			userId: payload.uid,
			expiresAt: new Date(exp),
		},
	}
}

/** Claims for a valid, unexpired token; null for anything else. */
export function readDocumentAccessToken(
	token: string | null | undefined,
	now: Date = new Date()
): DocumentAccessTokenClaims | null {
	const parts = token?.trim().split(".")
	if (!parts || parts.length !== 3 || parts[0] !== TOKEN_PREFIX) return null
	const [, body, signature] = parts as [string, string, string]
	const expected = Buffer.from(sign(body))
	const given = Buffer.from(signature)
	if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
	let payload: Payload
	try {
		payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Payload
	} catch {
		return null
	}
	if (payload.v !== TOKEN_VERSION || typeof payload.aid !== "string") return null
	if (typeof payload.sid !== "string" || typeof payload.exp !== "number") return null
	if (payload.exp <= now.getTime()) return null
	return {
		accessId: payload.aid,
		sessionId: payload.sid,
		userId: typeof payload.uid === "string" ? payload.uid : null,
		expiresAt: new Date(payload.exp),
	}
}
