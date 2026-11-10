import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"
import forge from "node-forge"

import { summarizeCertificate } from "./parse-p12.js"
import { rsaSignSha256Digest } from "./signing-key.js"
import { type CertificateSource, type ParsedKeystore, type SigningKey } from "./types.js"

const VERSION = 1
const IV_LENGTH = 12
const TAG_LENGTH = 16

export type EncryptedSigningKeyMaterial = {
	certificatePem: string
	chainPem: readonly string[]
	/** AES-256-GCM wrapping of the PKCS#8 DER. */
	encryptedPrivateKey: string
	/** 32-byte key-encryption key. */
	kek: Uint8Array
}

/**
 * Wrap a PKCS#8 PEM with AES-256-GCM.
 *
 * Layout: version byte, 12-byte IV, 16-byte tag, then ciphertext. The KEK is
 * not stored with the ciphertext.
 */
export function wrapPkcs8(privateKeyPem: string, kek: Uint8Array): string {
	assertKek(kek)
	const pkcs8 = Buffer.from(forge.pem.decode(privateKeyPem)[0]?.body ?? "", "binary")
	if (pkcs8.length === 0) {
		throw new Error("The seal private key is not a PEM")
	}
	const iv = randomBytes(IV_LENGTH)
	const cipher = createCipheriv("aes-256-gcm", kek, iv)
	const ciphertext = Buffer.concat([cipher.update(pkcs8), cipher.final()])
	const tag = cipher.getAuthTag()
	pkcs8.fill(0)
	return Buffer.concat([Buffer.from([VERSION]), iv, tag, ciphertext]).toString("base64")
}

/**
 * An RSA {@link SigningKey} whose private key exists only as ciphertext.
 *
 * `sign` decrypts, signs, and zeroizes the plaintext in `finally`. The
 * decrypted key is not stored on the object.
 */
export function encryptedSigningKey(material: EncryptedSigningKeyMaterial): SigningKey {
	assertKek(material.kek)
	const certificate = forge.pki.certificateFromPem(material.certificatePem)
	const publicKey = certificate.publicKey as { n?: { bitLength(): number } }
	const bits = publicKey.n?.bitLength()

	return {
		certificatePem: material.certificatePem,
		chainPem: material.chainPem,
		algorithm: bits ? `RSA-${bits}` : "RSA",
		async sign(digest: Uint8Array): Promise<Uint8Array> {
			const pkcs8 = unwrapPkcs8(material.encryptedPrivateKey, material.kek)
			let pem = ""
			try {
				pem = forge.pem.encode({ type: "PRIVATE KEY", body: pkcs8.toString("binary") })
				return rsaSignSha256Digest(pem, digest)
			} finally {
				pkcs8.fill(0)
				pem = ""
			}
		},
	}
}

/**
 * Confirm the certificate and the wrapped key are one pair.
 *
 * One signature, then the plaintext is zeroized inside `sign`. A mismatch or
 * a KEK that cannot open the ciphertext throws.
 */
export async function assertEncryptedKeyMatchesCertificate(
	material: EncryptedSigningKeyMaterial
): Promise<void> {
	const key = encryptedSigningKey(material)
	const digest = createHash("sha256").update("qsign-org-seal-boot-check").digest()
	let signature: Uint8Array
	try {
		signature = await key.sign(new Uint8Array(digest))
	} catch {
		throw new Error(
			"The organization seal could not be decrypted. SIGNING_SEAL_KEK does not match the key that wrapped it."
		)
	}
	const certificate = forge.pki.certificateFromPem(material.certificatePem)
	const verified = (certificate.publicKey as forge.pki.rsa.PublicKey).verify(
		digest.toString("binary"),
		Buffer.from(signature).toString("binary"),
		"RSASSA-PKCS1-V1_5"
	)
	if (!verified) {
		throw new Error("The organization seal certificate does not match its private key.")
	}
}

/**
 * Certificate source for the encrypted organization seal.
 *
 * `load` returns the public certificate only. The private key is decrypted
 * inside {@link SigningKey.sign}, never here.
 */
export class EncryptedSealSource implements CertificateSource {
	readonly kind = "org-seal" as const
	readonly signingKey: SigningKey

	constructor(private readonly material: EncryptedSigningKeyMaterial) {
		this.signingKey = encryptedSigningKey(material)
	}

	isConfigured(): boolean {
		return true
	}

	load(): Promise<ParsedKeystore> {
		const certificate = forge.pki.certificateFromPem(this.material.certificatePem)
		const der = forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes()
		return Promise.resolve({
			certificatePem: this.material.certificatePem,
			certificateDer: new Uint8Array(Buffer.from(der, "binary")),
			privateKeyPem: "",
			chainPem: [...this.material.chainPem],
			summary: summarizeCertificate(certificate),
		})
	}
}

function unwrapPkcs8(encryptedPrivateKey: string, kek: Uint8Array): Buffer {
	assertKek(kek)
	const packed = Buffer.from(encryptedPrivateKey, "base64")
	if (packed.length < 1 + IV_LENGTH + TAG_LENGTH || packed[0] !== VERSION) {
		throw new Error("The organization seal ciphertext is not a wrapped PKCS#8 key")
	}
	const iv = packed.subarray(1, 1 + IV_LENGTH)
	const tag = packed.subarray(1 + IV_LENGTH, 1 + IV_LENGTH + TAG_LENGTH)
	const ciphertext = packed.subarray(1 + IV_LENGTH + TAG_LENGTH)
	try {
		const decipher = createDecipheriv("aes-256-gcm", kek, iv)
		decipher.setAuthTag(tag)
		return Buffer.concat([decipher.update(ciphertext), decipher.final()])
	} catch {
		throw new Error(
			"The organization seal could not be decrypted. SIGNING_SEAL_KEK does not match the key that wrapped it."
		)
	}
}

/** Decode SIGNING_SEAL_KEK. The value is never included in the error. */
export function sealKekFromBase64(value: string): Uint8Array {
	const key = Buffer.from(value, "base64")
	if (key.length !== 32) {
		throw new Error("SIGNING_SEAL_KEK must be 32 bytes, base64-encoded")
	}
	return key
}

function assertKek(kek: Uint8Array): void {
	if (kek.byteLength !== 32) {
		throw new Error("SIGNING_SEAL_KEK must be 32 bytes")
	}
}
