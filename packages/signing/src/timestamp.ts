import { createHash, randomBytes } from "node:crypto"
import forge from "node-forge"

/** OID of the SHA-256 digest algorithm, as RFC 3161 wants it. */
const SHA256_OID = "2.16.840.1.101.3.4.2.1"

/** `id-aa-timeStampToken`: the unsigned attribute a signature timestamp lives in. */
export const TIMESTAMP_TOKEN_OID = "1.2.840.113549.1.9.16.2.14"

/** PKIStatus values that mean the TSA issued a token. */
const GRANTED_STATUSES = new Set([0, 1])

/** Why a timestamp could not be obtained. */
export type TimestampFailureCode =
	| "UNREACHABLE"
	| "REJECTED"
	| "MALFORMED_RESPONSE"
	| "NONCE_MISMATCH"
	| "IMPRINT_MISMATCH"

export class TimestampError extends Error {
	constructor(
		public readonly code: TimestampFailureCode,
		message: string
	) {
		super(message)
		this.name = "TimestampError"
	}
}

export type TimestampToken = {
	/** The DER `TimeStampToken` (a CMS ContentInfo), ready to embed. */
	der: Uint8Array
	/** The time the authority asserts, read back out of the token. */
	genTime: Date | null
}

/**
 * A source of RFC 3161 timestamps.
 *
 * An interface, not a concrete client, for the same reason
 * `CertificateSource` is one: a deployment points at DICT's authority, another
 * at a commercial one, and a test at a fixture that answers without a network.
 */
export interface TimestampAuthority {
	/** Timestamp the given digest. Throws {@link TimestampError} on refusal. */
	stamp(digest: Uint8Array): Promise<TimestampToken>
}

/**
 * Build a DER `TimeStampReq` for a SHA-256 digest.
 *
 * `certReq: true` asks the authority to include its own certificate in the
 * token. Without it the token cannot be validated offline later, which is the
 * whole point of embedding one (SC5 relies on it).
 *
 * The nonce is 16 random bytes and is checked on the way back: it is what
 * distinguishes a fresh response from a replayed recording of an earlier one.
 */
export function buildTimestampRequest(digest: Uint8Array): {
	der: Uint8Array
	nonce: Uint8Array
} {
	const nonce = randomBytes(16)
	// A leading zero byte keeps the nonce a POSITIVE integer: DER integers are
	// signed, and a high bit set would otherwise encode a negative nonce that
	// some authorities reject.
	const nonceBytes = nonce[0]! & 0x80 ? Buffer.concat([Buffer.from([0]), nonce]) : nonce

	const request = forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [
		// version
		forge.asn1.create(
			forge.asn1.Class.UNIVERSAL,
			forge.asn1.Type.INTEGER,
			false,
			forge.asn1.integerToDer(1).getBytes()
		),
		// messageImprint
		forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [
			forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [
				forge.asn1.create(
					forge.asn1.Class.UNIVERSAL,
					forge.asn1.Type.OID,
					false,
					forge.asn1.oidToDer(SHA256_OID).getBytes()
				),
				forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.NULL, false, ""),
			]),
			forge.asn1.create(
				forge.asn1.Class.UNIVERSAL,
				forge.asn1.Type.OCTETSTRING,
				false,
				Buffer.from(digest).toString("binary")
			),
		]),
		// nonce
		forge.asn1.create(
			forge.asn1.Class.UNIVERSAL,
			forge.asn1.Type.INTEGER,
			false,
			Buffer.from(nonceBytes).toString("binary")
		),
		// certReq
		forge.asn1.create(
			forge.asn1.Class.UNIVERSAL,
			forge.asn1.Type.BOOLEAN,
			false,
			String.fromCharCode(0xff)
		),
	])

	return {
		der: new Uint8Array(Buffer.from(forge.asn1.toDer(request).getBytes(), "binary")),
		nonce: new Uint8Array(nonceBytes),
	}
}

/**
 * Parse a DER `TimeStampResp`, checking it actually answers our request.
 *
 * Both checks matter and neither is optional:
 *
 * - the **nonce** must match, or the "timestamp" may be a replay of a token
 *   issued for someone else's document at some other time;
 * - the **message imprint** must match our digest, or the authority timestamped
 *   something other than what we asked about.
 *
 * A token that fails either is not a weaker timestamp — it is evidence about a
 * different document, so it is refused rather than attached.
 */
export function parseTimestampResponse(
	responseDer: Uint8Array,
	expected: { nonce: Uint8Array; digest: Uint8Array }
): TimestampToken {
	let response: forge.asn1.Asn1
	try {
		response = forge.asn1.fromDer(
			forge.util.createBuffer(Buffer.from(responseDer).toString("binary"))
		)
	} catch {
		throw new TimestampError("MALFORMED_RESPONSE", "The timestamp authority's reply is not DER.")
	}

	const top = response.value as forge.asn1.Asn1[]
	const statusInfo = top[0]?.value as forge.asn1.Asn1[] | undefined
	const statusDer = statusInfo?.[0]?.value

	if (typeof statusDer !== "string") {
		throw new TimestampError("MALFORMED_RESPONSE", "The timestamp reply carries no status.")
	}

	const status = Number(forge.asn1.derToInteger(forge.util.createBuffer(statusDer)))
	if (!GRANTED_STATUSES.has(status)) {
		throw new TimestampError(
			"REJECTED",
			`The timestamp authority refused the request (PKIStatus ${status}).`
		)
	}

	const tokenAsn1 = top[1]
	if (!tokenAsn1) {
		throw new TimestampError(
			"MALFORMED_RESPONSE",
			"The timestamp authority granted the request but returned no token."
		)
	}

	const tokenDer = Buffer.from(forge.asn1.toDer(tokenAsn1).getBytes(), "binary")
	const content = readTstInfo(tokenDer)

	if (!content) {
		throw new TimestampError("MALFORMED_RESPONSE", "The timestamp token carries no TSTInfo.")
	}

	if (!equalBytes(content.nonce, expected.nonce)) {
		throw new TimestampError(
			"NONCE_MISMATCH",
			"The timestamp does not answer this request — its nonce differs."
		)
	}

	if (!equalBytes(content.imprint, expected.digest)) {
		throw new TimestampError(
			"IMPRINT_MISMATCH",
			"The timestamp covers a different digest than the one submitted."
		)
	}

	return { der: new Uint8Array(tokenDer), genTime: content.genTime }
}

/** The TSA's genTime from a timestamp token, or null when the token cannot be read. */
export function genTimeOfTimestampToken(tokenDer: Uint8Array): Date | null {
	return readTstInfo(Buffer.from(tokenDer))?.genTime ?? null
}

/**
 * The digest a timestamp token claims to cover — its TSTInfo messageImprint.
 *
 * This is what makes a document timestamp checkable: the token is not a
 * detached signature over the file, so the only way to tie it to the bytes it
 * sits in is to compare this imprint against the digest of those bytes.
 * Null when the token cannot be read.
 */
export function imprintOfTimestampToken(tokenDer: Uint8Array): Uint8Array | null {
	return readTstInfo(Buffer.from(tokenDer))?.imprint ?? null
}

/** Nonce, imprint and genTime read out of a token's TSTInfo. */
function readTstInfo(tokenDer: Buffer): {
	nonce: Uint8Array | null
	imprint: Uint8Array | null
	genTime: Date | null
} | null {
	try {
		const token = forge.asn1.fromDer(forge.util.createBuffer(tokenDer.toString("binary")))
		// ContentInfo { contentType, [0] { SignedData { ..., encapContentInfo
		// { eContentType, [0] { OCTET STRING: TSTInfo } } } } }
		const signedData = ((token.value as forge.asn1.Asn1[])[1]?.value as forge.asn1.Asn1[])?.[0]
		const encap = ((signedData?.value as forge.asn1.Asn1[]) ?? []).find(
			node =>
				node.type === forge.asn1.Type.SEQUENCE && (node.value as forge.asn1.Asn1[]).length === 2
		)
		const eContent = ((encap?.value as forge.asn1.Asn1[]) ?? [])[1]
		const octet = (eContent?.value as forge.asn1.Asn1[])?.[0]
		const raw = typeof octet?.value === "string" ? octet.value : null
		if (!raw) return null

		const info = forge.asn1.fromDer(forge.util.createBuffer(raw))
		const fields = info.value as forge.asn1.Asn1[]

		// TSTInfo ::= SEQUENCE { version, policy, messageImprint, serialNumber,
		//                        genTime, accuracy?, ordering?, nonce?, ... }
		const imprintSeq = fields[2]?.value as forge.asn1.Asn1[] | undefined
		const imprintOctet = imprintSeq?.[1]?.value
		const imprint =
			typeof imprintOctet === "string" ? new Uint8Array(Buffer.from(imprintOctet, "binary")) : null

		const genTimeNode = fields.find(node => node.type === forge.asn1.Type.GENERALIZEDTIME)
		const genTime =
			typeof genTimeNode?.value === "string"
				? forge.asn1.generalizedTimeToDate(genTimeNode.value)
				: null

		// The nonce is the last INTEGER before any optional tagged fields, and
		// always follows genTime when present.
		const genTimeIndex = fields.indexOf(genTimeNode as forge.asn1.Asn1)
		const nonceNode = fields
			.slice(genTimeIndex + 1)
			.find(node => node.type === forge.asn1.Type.INTEGER)
		const nonce =
			typeof nonceNode?.value === "string"
				? new Uint8Array(Buffer.from(nonceNode.value, "binary"))
				: null

		return { nonce, imprint, genTime }
	} catch {
		return null
	}
}

/** Byte equality that tolerates a DER integer's leading zero padding. */
function equalBytes(actual: Uint8Array | null, expected: Uint8Array): boolean {
	if (!actual) return false
	const strip = (bytes: Uint8Array) => (bytes[0] === 0 ? bytes.subarray(1) : bytes)
	const left = Buffer.from(strip(actual))
	const right = Buffer.from(strip(expected))
	return left.equals(right)
}

/**
 * An RFC 3161 client over HTTP.
 *
 * Deliberately thin: build the request, post it, verify the reply answers it.
 * Retries are the caller's business — the pipeline has a policy for what an
 * unreachable authority means (`tsaOutagePolicy`) and this client must not
 * quietly paper over it.
 */
export class HttpTimestampAuthority implements TimestampAuthority {
	constructor(
		private readonly url: string,
		private readonly options: { timeoutMs?: number } = {}
	) {}

	async stamp(digest: Uint8Array): Promise<TimestampToken> {
		const { der, nonce } = buildTimestampRequest(digest)

		let response: Response
		try {
			response = await fetch(this.url, {
				method: "POST",
				headers: {
					"Content-Type": "application/timestamp-query",
					"Accept": "application/timestamp-reply",
				},
				body: Buffer.from(der),
				signal: AbortSignal.timeout(this.options.timeoutMs ?? 10_000),
			})
		} catch (error) {
			throw new TimestampError(
				"UNREACHABLE",
				`The timestamp authority could not be reached: ${
					error instanceof Error ? error.message : "unknown error"
				}`
			)
		}

		if (!response.ok) {
			throw new TimestampError(
				"UNREACHABLE",
				`The timestamp authority answered ${response.status}.`
			)
		}

		let body: Uint8Array
		try {
			body = new Uint8Array(await response.arrayBuffer())
		} catch (error) {
			throw new TimestampError(
				"UNREACHABLE",
				`The timestamp authority's reply could not be read: ${
					error instanceof Error ? error.message : "unknown error"
				}`
			)
		}
		return parseTimestampResponse(body, { nonce, digest })
	}
}

/** SHA-256 of a signature's bytes, which is what a signature timestamp covers. */
export function digestForTimestamp(signatureBytes: Uint8Array): Uint8Array {
	return new Uint8Array(createHash("sha256").update(signatureBytes).digest())
}
