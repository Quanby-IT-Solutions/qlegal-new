import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

const ENVELOPE_PREFIX = "qlegal:v1:aes-256-gcm:"
const ALGORITHM = "aes-256-gcm"
const IV_BYTES = 12

type EnvelopePayload = {
	alg: typeof ALGORITHM
	iv: string
	tag: string
	ct: string
}

export function isEnvelopeEncrypted(value: string | null | undefined): boolean {
	return typeof value === "string" && value.startsWith(ENVELOPE_PREFIX)
}

export function decodeEnvelopeEncryptionKey(material: string): Buffer {
	const value = material.trim()
	let decoded: Buffer
	if (value.startsWith("base64:")) {
		decoded = Buffer.from(value.slice("base64:".length), "base64")
	} else if (value.startsWith("hex:")) {
		decoded = Buffer.from(value.slice("hex:".length), "hex")
	} else if (/^[a-f0-9]{64}$/i.test(value)) {
		decoded = Buffer.from(value, "hex")
	} else {
		decoded = Buffer.from(value, "utf8")
	}

	if (decoded.length !== 32) {
		throw new Error("Envelope encryption key must decode to exactly 32 bytes")
	}
	return decoded
}

export function isValidEnvelopeEncryptionKey(material: string | undefined): boolean {
	if (!material?.trim()) return false
	try {
		decodeEnvelopeEncryptionKey(material)
		return true
	} catch {
		return false
	}
}

export function encryptEnvelopeString(plaintext: string, keyMaterial: string | undefined): string {
	if (!keyMaterial?.trim()) throw new Error("DATA_ENCRYPTION_KEY is not configured")
	const key = decodeEnvelopeEncryptionKey(keyMaterial)
	const iv = randomBytes(IV_BYTES)
	const cipher = createCipheriv(ALGORITHM, key, iv)
	const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
	const payload: EnvelopePayload = {
		alg: ALGORITHM,
		iv: iv.toString("base64url"),
		tag: cipher.getAuthTag().toString("base64url"),
		ct: ciphertext.toString("base64url"),
	}
	return `${ENVELOPE_PREFIX}${Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")}`
}

export function decryptEnvelopeString(envelope: string, keyMaterial: string | undefined): string {
	if (!keyMaterial?.trim()) throw new Error("DATA_ENCRYPTION_KEY is not configured")
	if (!isEnvelopeEncrypted(envelope)) throw new Error("Value is not an encrypted envelope")
	const key = decodeEnvelopeEncryptionKey(keyMaterial)
	const encoded = envelope.slice(ENVELOPE_PREFIX.length)
	const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as EnvelopePayload
	if (payload.alg !== ALGORITHM) throw new Error("Unsupported envelope algorithm")

	const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(payload.iv, "base64url"))
	decipher.setAuthTag(Buffer.from(payload.tag, "base64url"))
	return Buffer.concat([
		decipher.update(Buffer.from(payload.ct, "base64url")),
		decipher.final(),
	]).toString("utf8")
}

export function maskSecretLast4(secret: string | null | undefined): string | null {
	const trimmed = secret?.trim()
	if (!trimmed) return null
	return `...${trimmed.slice(-4)}`
}
