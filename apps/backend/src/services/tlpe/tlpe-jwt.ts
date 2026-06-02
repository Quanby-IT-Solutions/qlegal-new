import { createHmac, timingSafeEqual } from "node:crypto"

function base64UrlEncode(input: Buffer | string): string {
	const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input
	return buf.toString("base64url")
}

function base64UrlDecode(input: string): Buffer {
	return Buffer.from(input, "base64url")
}

/** Sign a JWT payload with HS256 using TLPE Secret (Easy Payment Link `key` field). */
export function signTlpeJwt(payload: Record<string, unknown>, secret: string): string {
	const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }))
	const body = base64UrlEncode(JSON.stringify(payload))
	const data = `${header}.${body}`
	const signature = createHmac("sha256", secret).update(data).digest("base64url")
	return `${data}.${signature}`
}

/** Verify HS256 JWT; returns decoded payload or null if invalid. */
export function verifyTlpeJwt<T extends Record<string, unknown>>(
	token: string,
	secret: string
): T | null {
	const parts = token.split(".")
	if (parts.length !== 3) return null
	const [headerB64, payloadB64, sigB64] = parts
	if (!headerB64 || !payloadB64 || !sigB64) return null

	const data = `${headerB64}.${payloadB64}`
	const expected = createHmac("sha256", secret).update(data).digest()
	let actual: Buffer
	try {
		actual = base64UrlDecode(sigB64)
	} catch {
		return null
	}
	if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
		return null
	}

	try {
		return JSON.parse(base64UrlDecode(payloadB64).toString("utf8")) as T
	} catch {
		return null
	}
}
