import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"

/**
 * Just enough of the ISO 32000-2 standard security handler (V5 / R6, AES-256) to extend
 * an encrypted PDF with an incremental signature.
 *
 * qpdf writes the encryption; this module only recovers the file key from the open
 * password and encrypts the handful of strings a signature placeholder adds. V5 uses the
 * file key directly for every object (no per-object key), so strings in objects that are
 * copied verbatim into an incremental update stay valid.
 */

export class PdfEncryptionError extends Error {
	constructor(message: string) {
		super(message)
		this.name = "PdfEncryptionError"
	}
}

const ESCAPES: Record<string, number> = {
	n: 10,
	r: 13,
	t: 9,
	b: 8,
	f: 12,
	"(": 40,
	")": 41,
	"\\": 92,
}

/** A PDF string value (literal or hex) that follows `/key` in dictionary text read as latin1. */
export function readPdfStringValue(dictionary: string, key: string): Buffer | undefined {
	const pattern = new RegExp(`/${key}(?![A-Za-z0-9])\\s*`, "g")
	const match = pattern.exec(dictionary)
	if (!match) return undefined
	let index = pattern.lastIndex
	if (dictionary[index] === "<") {
		const end = dictionary.indexOf(">", index)
		if (end < 0) return undefined
		return Buffer.from(dictionary.slice(index + 1, end).replace(/\s+/g, ""), "hex")
	}
	if (dictionary[index] !== "(") return undefined
	const out: number[] = []
	let depth = 0
	for (index += 1; index < dictionary.length; index += 1) {
		const char = dictionary[index] as string
		if (char === "\\") {
			index += 1
			const next = dictionary[index] ?? ""
			const escaped = ESCAPES[next]
			if (escaped !== undefined) {
				out.push(escaped)
			} else if (/[0-7]/.test(next)) {
				let octal = next
				while (octal.length < 3 && /[0-7]/.test(dictionary[index + 1] ?? "")) {
					index += 1
					octal += dictionary[index]
				}
				out.push(parseInt(octal, 8) & 0xff)
			} else if (next === "\r") {
				if (dictionary[index + 1] === "\n") index += 1
			} else if (next !== "\n" && next) {
				out.push(next.charCodeAt(0) & 0xff)
			}
		} else if (char === "(") {
			depth += 1
			out.push(40)
		} else if (char === ")") {
			if (depth === 0) break
			depth -= 1
			out.push(41)
		} else {
			out.push(char.charCodeAt(0) & 0xff)
		}
	}
	return Buffer.from(out)
}

function readInteger(dictionary: string, key: string): number | undefined {
	const match = new RegExp(`/${key}\\s+(-?\\d+)`).exec(dictionary)
	return match?.[1] ? parseInt(match[1], 10) : undefined
}

/** Algorithm 2.B (ISO 32000-2, 7.6.4.3.4): the R6 password hash. */
function hash2B(password: Buffer, salt: Buffer, userData: Buffer): Buffer {
	let key = createHash("sha256").update(Buffer.concat([password, salt, userData])).digest()
	for (let round = 0; ; round += 1) {
		const block = Buffer.concat([password, key, userData])
		const repeated = Buffer.concat(Array.from({ length: 64 }, () => block))
		const cipher = createCipheriv("aes-128-cbc", key.subarray(0, 16), key.subarray(16, 32))
		cipher.setAutoPadding(false)
		const encrypted = Buffer.concat([cipher.update(repeated), cipher.final()])
		let sum = 0
		for (let index = 0; index < 16; index += 1) sum += encrypted[index] as number
		const algorithm = (["sha256", "sha384", "sha512"] as const)[sum % 3] as string
		key = createHash(algorithm).update(encrypted).digest()
		if (round >= 63 && (encrypted[encrypted.length - 1] as number) <= round - 31) break
	}
	return key.subarray(0, 32)
}

function aes256NoIvDecrypt(key: Buffer, data: Buffer): Buffer {
	const decipher = createDecipheriv("aes-256-cbc", key, Buffer.alloc(16))
	decipher.setAutoPadding(false)
	return Buffer.concat([decipher.update(data), decipher.final()])
}

/**
 * Algorithm 2.A: the file encryption key from the open (user) or owner password.
 * `encryptDictionary` is the body of the `/Encrypt` dictionary read as latin1.
 * Checks `/Perms` (Algorithm 13) so a wrong key can never be used to write strings.
 */
export function deriveAes256FileKey(encryptDictionary: string, password: string): Buffer {
	const version = readInteger(encryptDictionary, "V")
	const revision = readInteger(encryptDictionary, "R")
	if (version !== 5 || revision !== 6) {
		throw new PdfEncryptionError(
			`Only AES-256 (V5/R6) encryption is supported, found V=${version} R=${revision}.`
		)
	}
	const owner = readPdfStringValue(encryptDictionary, "O")
	const user = readPdfStringValue(encryptDictionary, "U")
	const ownerKey = readPdfStringValue(encryptDictionary, "OE")
	const userKey = readPdfStringValue(encryptDictionary, "UE")
	const perms = readPdfStringValue(encryptDictionary, "Perms")
	if (
		owner?.length !== 48 ||
		user?.length !== 48 ||
		ownerKey?.length !== 32 ||
		userKey?.length !== 32 ||
		perms?.length !== 16
	) {
		throw new PdfEncryptionError("The /Encrypt dictionary is missing an AES-256 entry.")
	}
	// SASLprep reduces to NFKC for the ASCII passwords this platform generates.
	const secret = Buffer.from(password.normalize("NFKC"), "utf8").subarray(0, 127)
	const empty = Buffer.alloc(0)
	let fileKey: Buffer
	if (hash2B(secret, user.subarray(32, 40), empty).equals(user.subarray(0, 32))) {
		fileKey = aes256NoIvDecrypt(hash2B(secret, user.subarray(40, 48), empty), userKey)
	} else if (
		hash2B(secret, owner.subarray(32, 40), user.subarray(0, 48)).equals(owner.subarray(0, 32))
	) {
		fileKey = aes256NoIvDecrypt(
			hash2B(secret, owner.subarray(40, 48), user.subarray(0, 48)),
			ownerKey
		)
	} else {
		throw new PdfEncryptionError("The password does not open this PDF.")
	}
	const decipher = createDecipheriv("aes-256-ecb", fileKey, null)
	decipher.setAutoPadding(false)
	const decoded = Buffer.concat([decipher.update(perms), decipher.final()])
	if (decoded.subarray(9, 12).toString("latin1") !== "adb") {
		throw new PdfEncryptionError("The /Perms check failed for this PDF.")
	}
	return fileKey
}

/** AESV3 string encryption: a random 16-byte IV followed by AES-256-CBC with PKCS#7 padding. */
export function aes256StringEncryptor(fileKey: Buffer): (plain: Buffer) => Buffer {
	return plain => {
		const iv = randomBytes(16)
		const cipher = createCipheriv("aes-256-cbc", fileKey, iv)
		return Buffer.concat([iv, cipher.update(plain), cipher.final()])
	}
}
