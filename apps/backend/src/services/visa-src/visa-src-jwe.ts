import {
	constants,
	createCipheriv,
	createDecipheriv,
	createPrivateKey,
	createPublicKey,
	privateDecrypt,
	publicEncrypt,
	randomBytes,
} from "node:crypto"

function base64UrlEncode(buffer: Buffer): string {
	return buffer.toString("base64url")
}

function base64UrlDecode(value: string): Buffer {
	return Buffer.from(value, "base64url")
}

export interface VisaSrcJweEncryptOptions {
	/** Visa PAN encryption header — required for inbound card/consumer JWE. */
	typ?: string
	kid?: string
	iat?: number
}

/** JWE compact serialization (RSA-OAEP-256 + A256GCM) for Visa SRC sandbox PAN / payload fields. */
export function visaSrcJweEncrypt(
	plaintext: string,
	publicKeyPem: string,
	options: VisaSrcJweEncryptOptions = {}
): string {
	const header: Record<string, string | number> = { alg: "RSA-OAEP-256", enc: "A256GCM" }
	if (options.typ) header.typ = options.typ
	if (options.kid) header.kid = options.kid
	if (options.iat !== undefined) header.iat = options.iat
	const encodedHeader = base64UrlEncode(Buffer.from(JSON.stringify(header), "utf8"))
	const contentEncryptionKey = randomBytes(32)
	const publicKey = createPublicKey(publicKeyPem)
	const encryptedKey = publicEncrypt(
		{
			key: publicKey,
			oaepHash: "sha256",
			padding: constants.RSA_PKCS1_OAEP_PADDING,
		},
		contentEncryptionKey
	)
	const iv = randomBytes(12)
	const cipher = createCipheriv("aes-256-gcm", contentEncryptionKey, iv)
	const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
	const authTag = cipher.getAuthTag()

	return [
		encodedHeader,
		base64UrlEncode(encryptedKey),
		base64UrlEncode(iv),
		base64UrlEncode(ciphertext),
		base64UrlEncode(authTag),
	].join(".")
}

/** Decrypt Visa sandbox outbound `encryptedPayload` using the asset private key. */
export function visaSrcJweDecrypt(compactJwe: string, privateKeyPem: string): string {
	const segments = compactJwe.trim().split(".")
	if (segments.length !== 5) {
		throw new Error("Visa SRC JWE must use five-part compact serialization")
	}

	const [, encodedEncryptedKey, encodedIv, encodedCiphertext, encodedAuthTag] = segments
	if (!encodedEncryptedKey || !encodedIv || !encodedCiphertext || !encodedAuthTag) {
		throw new Error("Visa SRC JWE is missing required segments")
	}
	const privateKey = createPrivateKey(privateKeyPem)
	const contentEncryptionKey = privateDecrypt(
		{
			key: privateKey,
			oaepHash: "sha256",
			padding: constants.RSA_PKCS1_OAEP_PADDING,
		},
		base64UrlDecode(encodedEncryptedKey)
	)

	const decipher = createDecipheriv("aes-256-gcm", contentEncryptionKey, base64UrlDecode(encodedIv))
	decipher.setAuthTag(base64UrlDecode(encodedAuthTag))
	const plaintext = Buffer.concat([
		decipher.update(base64UrlDecode(encodedCiphertext)),
		decipher.final(),
	])
	return plaintext.toString("utf8")
}
