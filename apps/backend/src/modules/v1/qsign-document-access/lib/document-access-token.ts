import { createHmac, hkdfSync, randomUUID, timingSafeEqual } from "node:crypto"

import { env } from "@/config/env.config"

/** How long one correct password keeps the verification page open. */
export const DOCUMENT_ACCESS_TOKEN_TTL_MS = 30 * 60 * 1000

const TOKEN_VERSION = 1
const TOKEN_PREFIX = "qda1"

/**
 * A Tier 2 verifier token (email one-time code), as opposed to a password unlock. It is
 * scoped to the sealed PDF only and re-checks the principal's view setting on every read.
 */
export type DocumentAccessVerifierClaims = {
	/** PR1 verification session (`V-YYYYMMDD-XXXXX`) the reads are logged under. */
	verificationSessionId: string
	/** `qsign_verification_code_requests.id`. */
	requestId: string
	email: string
	/** Verification trail channel the verifier arrived by. */
	channel: "qr_link" | "manual_entry" | "enb"
}

export type DocumentAccessTokenClaims = {
	/** `qsign_document_access.id`. */
	accessId: string
	/** Minted per unlock; every view on this token is logged under it. */
	sessionId: string
	/** Signed-in user at unlock, when there was one. */
	userId: string | null
	expiresAt: Date
	/** Set only on Tier 2 verifier tokens. */
	verifier: DocumentAccessVerifierClaims | null
}

type VerifierPayload = { vsid: string; rid: string; em: string; ch: string }

type Payload = {
	v: number
	aid: string
	sid: string
	uid: string | null
	exp: number
	/** Tier 2 verifier scope; absent on password unlock tokens. */
	vf?: VerifierPayload
}

const VERIFIER_CHANNELS = new Set(["qr_link", "manual_entry", "enb"])

function verifierFrom(payload: Payload): DocumentAccessVerifierClaims | null {
	const vf = payload.vf
	if (!vf || typeof vf !== "object") return null
	if (typeof vf.vsid !== "string" || typeof vf.rid !== "string" || typeof vf.em !== "string") {
		return null
	}
	return {
		verificationSessionId: vf.vsid,
		requestId: vf.rid,
		email: vf.em,
		channel: VERIFIER_CHANNELS.has(vf.ch)
			? (vf.ch as DocumentAccessVerifierClaims["channel"])
			: "qr_link",
	}
}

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
	/** Tier 2: scope the token to a verifier who passed the email code. */
	verifier?: DocumentAccessVerifierClaims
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
		...(input.verifier
			? {
					vf: {
						vsid: input.verifier.verificationSessionId,
						rid: input.verifier.requestId,
						em: input.verifier.email,
						ch: input.verifier.channel,
					},
				}
			: {}),
	}
	const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
	return {
		token: `${TOKEN_PREFIX}.${body}.${sign(body)}`,
		claims: {
			accessId: payload.aid,
			sessionId: payload.sid,
			userId: payload.uid,
			expiresAt: new Date(exp),
			verifier: verifierFrom(payload),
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
		verifier: verifierFrom(payload),
	}
}
