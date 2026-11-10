import { createHash } from "node:crypto"
import forge from "node-forge"

/** OCSP's `id-pkix-ocsp-basic` response type. */
const OCSP_BASIC_RESPONSE_OID = "1.3.6.1.5.5.7.48.1.1"

/** SHA-1 is mandated for the OCSP CertID hashes, not chosen. */
const SHA1_OID = "1.3.14.3.2.26"

/** What a revocation check concluded. */
export type RevocationStatus = "GOOD" | "REVOKED" | "UNKNOWN"

/** Why a check could not reach a conclusion. */
export type RevocationFailureCode =
	| "NO_ENDPOINTS"
	| "UNREACHABLE"
	| "MALFORMED_RESPONSE"
	| "ISSUER_UNKNOWN"

export class RevocationError extends Error {
	constructor(
		public readonly code: RevocationFailureCode,
		message: string
	) {
		super(message)
		this.name = "RevocationError"
	}
}

/**
 * The outcome of a revocation check, plus the evidence that produced it.
 *
 * The raw response is kept because SC5 embeds it: a validator years from now
 * needs the authority's own signed statement, not this service's summary of it.
 */
export type RevocationEvidence = {
	status: RevocationStatus
	/** How the answer was obtained. */
	source: "ocsp" | "crl"
	/** The endpoint that answered. */
	url: string
	/** When the responder produced it, where it says so. */
	producedAt: Date | null
	/** When the answer stops being current, where it says so. */
	nextUpdate: Date | null
	/** When the certificate was revoked, for a REVOKED verdict. */
	revokedAt: Date | null
	/** The authority's signed response, base64 — embedded into the DSS by SC5. */
	responseBase64: string
}

/**
 * A source of revocation answers.
 *
 * An interface for the same reason the certificate and timestamp sources are:
 * the endpoints come from the certificate, the transport is swappable, and a
 * test must be able to answer without a network.
 */
export interface RevocationFetcher {
	/** Check one certificate against its own advertised endpoints. */
	check(input: {
		certificatePem: string
		issuerPem: string
		ocspUrls: readonly string[]
		crlUrls: readonly string[]
	}): Promise<RevocationEvidence>
}

/**
 * Build a DER OCSPRequest for one certificate.
 *
 * The CertID identifies the certificate by its ISSUER's name and key hashes
 * plus its serial — never by the certificate itself, which is why the issuer
 * is required here and why a check cannot be made without it.
 *
 * SHA-1 is used for those two hashes because RFC 6960 specifies it for CertID;
 * it is an identifier, not a security property, and responders reject requests
 * that use anything else.
 */
export function buildOcspRequest(certificatePem: string, issuerPem: string): Uint8Array {
	const certificate = forge.pki.certificateFromPem(certificatePem)
	const issuer = forge.pki.certificateFromPem(issuerPem)

	const issuerNameDer = forge.asn1
		.toDer(forge.pki.distinguishedNameToAsn1(issuer.subject))
		.getBytes()
	const issuerNameHash = createHash("sha1").update(Buffer.from(issuerNameDer, "binary")).digest()

	// The issuer's public key BIT STRING contents, without the unused-bits byte.
	const publicKeyAsn1 = forge.pki.publicKeyToAsn1(issuer.publicKey)
	const publicKeyDer = forge.asn1.toDer(publicKeyAsn1).getBytes()
	const bitString = forge.asn1.fromDer(forge.util.createBuffer(publicKeyDer))
	const keyBits = ((bitString.value as forge.asn1.Asn1[])[1]?.value as string) ?? ""
	const issuerKeyHash = createHash("sha1")
		.update(Buffer.from(keyBits.slice(1), "binary"))
		.digest()

	const { asn1 } = forge
	const certId = asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, [
		asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, [
			asn1.create(asn1.Class.UNIVERSAL, asn1.Type.OID, false, asn1.oidToDer(SHA1_OID).getBytes()),
			asn1.create(asn1.Class.UNIVERSAL, asn1.Type.NULL, false, ""),
		]),
		asn1.create(
			asn1.Class.UNIVERSAL,
			asn1.Type.OCTETSTRING,
			false,
			issuerNameHash.toString("binary")
		),
		asn1.create(
			asn1.Class.UNIVERSAL,
			asn1.Type.OCTETSTRING,
			false,
			issuerKeyHash.toString("binary")
		),
		asn1.create(
			asn1.Class.UNIVERSAL,
			asn1.Type.INTEGER,
			false,
			forge.util.hexToBytes(normalizeSerialHex(certificate.serialNumber))
		),
	])

	const request = asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, [
		// tbsRequest
		asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, [
			// requestList
			asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, [
				asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, [certId]),
			]),
		]),
	])

	return new Uint8Array(Buffer.from(asn1.toDer(request).getBytes(), "binary"))
}

/** A DER INTEGER needs an even-length hex string, and a positive sign byte. */
function normalizeSerialHex(serial: string): string {
	let hex = serial.length % 2 === 1 ? `0${serial}` : serial
	// A leading byte ≥ 0x80 would encode a negative serial.
	if (Number.parseInt(hex.slice(0, 2), 16) >= 0x80) hex = `00${hex}`
	return hex
}

/**
 * Read a certificate's status out of a DER OCSPResponse.
 *
 * The three statuses are kept distinct. `UNKNOWN` is NOT a pass: it means the
 * responder does not recognise the certificate, which for a certificate that
 * is supposed to have come from that authority is itself a reason to stop.
 */
export function parseOcspResponse(responseDer: Uint8Array): {
	status: RevocationStatus
	producedAt: Date | null
	nextUpdate: Date | null
	revokedAt: Date | null
} {
	let response: forge.asn1.Asn1
	try {
		response = forge.asn1.fromDer(
			forge.util.createBuffer(Buffer.from(responseDer).toString("binary"))
		)
	} catch {
		throw new RevocationError("MALFORMED_RESPONSE", "The OCSP reply is not DER.")
	}

	const top = response.value as forge.asn1.Asn1[]
	const statusDer = top[0]?.value
	if (typeof statusDer !== "string") {
		throw new RevocationError("MALFORMED_RESPONSE", "The OCSP reply carries no status.")
	}

	// OCSPResponseStatus: 0 = successful.
	const responseStatus = statusDer.charCodeAt(0)
	if (responseStatus !== 0) {
		throw new RevocationError(
			"MALFORMED_RESPONSE",
			`The OCSP responder refused the request (status ${responseStatus}).`
		)
	}

	const bytes = top[1]
	const responseBytes = (bytes?.value as forge.asn1.Asn1[])?.[0]
	const fields = (responseBytes?.value as forge.asn1.Asn1[]) ?? []
	const typeOid = typeof fields[0]?.value === "string" ? forge.asn1.derToOid(fields[0].value) : null

	if (typeOid !== OCSP_BASIC_RESPONSE_OID) {
		throw new RevocationError("MALFORMED_RESPONSE", "The OCSP reply is not a basic response.")
	}

	const basicDer = fields[1]?.value
	if (typeof basicDer !== "string") {
		throw new RevocationError("MALFORMED_RESPONSE", "The OCSP basic response is empty.")
	}

	const basic = forge.asn1.fromDer(forge.util.createBuffer(basicDer))
	const tbs = (basic.value as forge.asn1.Asn1[])[0]
	const tbsFields = (tbs?.value as forge.asn1.Asn1[]) ?? []

	const producedAt = findGeneralizedTime(tbsFields)
	// `responses` is the SEQUENCE OF SingleResponse; the first entry answers the
	// single certificate this client asks about.
	const responses = [...tbsFields]
		.reverse()
		.find(node => node.type === forge.asn1.Type.SEQUENCE && Array.isArray(node.value))
	const single = ((responses?.value as forge.asn1.Asn1[]) ?? [])[0]
	const singleFields = (single?.value as forge.asn1.Asn1[]) ?? []

	// certStatus is the context-specific CHOICE right after certID.
	const certStatus = singleFields.find(
		node => node.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && node.type <= 2
	)

	let status: RevocationStatus = "UNKNOWN"
	let revokedAt: Date | null = null

	if (certStatus?.type === 0) {
		status = "GOOD"
	} else if (certStatus?.type === 1) {
		status = "REVOKED"
		revokedAt = findGeneralizedTime(certStatus.value)
	}

	const times = singleFields.filter(node => node.type === forge.asn1.Type.GENERALIZEDTIME)
	// `nextUpdate` is `[0] EXPLICIT`, so it is CONSTRUCTED. A GOOD certStatus is
	// also tagged `[0]` but is PRIMITIVE — without that discriminator the status
	// node is mistaken for the validity window and nextUpdate reads as absent.
	const nextUpdateNode = singleFields.find(
		node =>
			node.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC &&
			node.type === 0 &&
			Array.isArray(node.value)
	)
	const nextUpdate =
		findGeneralizedTime(nextUpdateNode?.value) ?? (times.length > 1 ? toDate(times[1]) : null)

	return { status, producedAt, nextUpdate, revokedAt }
}

function toDate(node: forge.asn1.Asn1 | undefined): Date | null {
	if (typeof node?.value !== "string") return null
	try {
		return forge.asn1.generalizedTimeToDate(node.value)
	} catch {
		return null
	}
}

/**
 * The first GENERALIZEDTIME among a node's children.
 *
 * Guards on `Array.isArray` because a context-specific node's `value` is a
 * string when the tag is primitive and an array when it is constructed — and
 * which one a responder sends for `nextUpdate` varies.
 */
function findGeneralizedTime(nodes: unknown): Date | null {
	if (!Array.isArray(nodes)) return null
	return toDate(
		(nodes as forge.asn1.Asn1[]).find(node => node.type === forge.asn1.Type.GENERALIZEDTIME)
	)
}

/**
 * Whether a CRL lists the given serial as revoked.
 *
 * Parsed by hand because node-forge does not read CRLs. Only the two fields
 * that matter are walked — `revokedCertificates` and `nextUpdate` — rather
 * than decoding the whole structure, which keeps this immune to the optional
 * extensions different authorities include.
 */
export function parseCrl(
	crlDer: Uint8Array,
	serialNumber: string
): { status: RevocationStatus; nextUpdate: Date | null; revokedAt: Date | null } {
	let crl: forge.asn1.Asn1
	try {
		crl = forge.asn1.fromDer(forge.util.createBuffer(Buffer.from(crlDer).toString("binary")))
	} catch {
		throw new RevocationError("MALFORMED_RESPONSE", "The CRL is not DER.")
	}

	// CertificateList ::= SEQUENCE { tbsCertList, signatureAlgorithm, signature }
	const tbs = (crl.value as forge.asn1.Asn1[])[0]
	const fields = (tbs?.value as forge.asn1.Asn1[]) ?? []

	const times = fields.filter(
		node => node.type === forge.asn1.Type.UTCTIME || node.type === forge.asn1.Type.GENERALIZEDTIME
	)
	// thisUpdate then nextUpdate; the latter is optional.
	const nextUpdate = times.length > 1 ? parseTime(times[1]) : null

	// revokedCertificates is the SEQUENCE OF after the update times, before any
	// [0] EXPLICIT extensions.
	const revokedList = fields.find(
		node =>
			node.type === forge.asn1.Type.SEQUENCE &&
			Array.isArray(node.value) &&
			(node.value as forge.asn1.Asn1[]).every(entry => entry.type === forge.asn1.Type.SEQUENCE) &&
			(node.value as forge.asn1.Asn1[]).length > 0 &&
			fields.indexOf(node) > fields.indexOf(times[0] ?? node)
	)

	const wanted = normalizeSerialHex(serialNumber).replace(/^00/, "").toLowerCase()

	for (const entry of (revokedList?.value as forge.asn1.Asn1[]) ?? []) {
		const entryFields = entry.value as forge.asn1.Asn1[]
		const serialDer = entryFields[0]?.value
		if (typeof serialDer !== "string") continue

		const serialHex = forge.util.bytesToHex(serialDer).replace(/^00/, "").toLowerCase()
		if (serialHex !== wanted) continue

		return { status: "REVOKED", nextUpdate, revokedAt: parseTime(entryFields[1]) }
	}

	// Absence from the list is the CRL's way of saying "not revoked".
	return { status: "GOOD", nextUpdate, revokedAt: null }
}

function parseTime(node: forge.asn1.Asn1 | undefined): Date | null {
	if (typeof node?.value !== "string") return null
	try {
		return node.type === forge.asn1.Type.UTCTIME
			? forge.asn1.utcTimeToDate(node.value)
			: forge.asn1.generalizedTimeToDate(node.value)
	} catch {
		return null
	}
}

/**
 * Revocation over HTTP: OCSP first, CRL as a fallback.
 *
 * OCSP is preferred because it answers about ONE certificate and is current to
 * the minute; a CRL is a whole-authority list that may be hours old and
 * megabytes large. The fallback exists because not every CA runs a responder,
 * and refusing to sign for that reason would be refusing for the CA's choice
 * rather than for anything about the certificate.
 */
export class HttpRevocationFetcher implements RevocationFetcher {
	constructor(private readonly options: { timeoutMs?: number } = {}) {}

	async check(input: {
		certificatePem: string
		issuerPem: string
		ocspUrls: readonly string[]
		crlUrls: readonly string[]
	}): Promise<RevocationEvidence> {
		if (input.ocspUrls.length === 0 && input.crlUrls.length === 0) {
			throw new RevocationError(
				"NO_ENDPOINTS",
				"This certificate advertises no OCSP responder or CRL distribution point, " +
					"so its revocation status cannot be checked."
			)
		}

		const failures: string[] = []

		for (const url of input.ocspUrls) {
			try {
				return await this.viaOcsp(url, input.certificatePem, input.issuerPem)
			} catch (error) {
				failures.push(`${url}: ${error instanceof Error ? error.message : "unknown"}`)
			}
		}

		const serial = forge.pki.certificateFromPem(input.certificatePem).serialNumber
		for (const url of input.crlUrls) {
			try {
				return await this.viaCrl(url, serial)
			} catch (error) {
				failures.push(`${url}: ${error instanceof Error ? error.message : "unknown"}`)
			}
		}

		throw new RevocationError(
			"UNREACHABLE",
			`No revocation source could be reached (${failures.join("; ")}).`
		)
	}

	private async viaOcsp(
		url: string,
		certificatePem: string,
		issuerPem: string
	): Promise<RevocationEvidence> {
		const request = buildOcspRequest(certificatePem, issuerPem)

		const response = await fetch(url, {
			method: "POST",
			headers: {
				"Content-Type": "application/ocsp-request",
				"Accept": "application/ocsp-response",
			},
			body: Buffer.from(request),
			signal: AbortSignal.timeout(this.options.timeoutMs ?? 10_000),
		})

		if (!response.ok) {
			throw new RevocationError("UNREACHABLE", `The responder answered ${response.status}.`)
		}

		const body = new Uint8Array(await response.arrayBuffer())
		const parsed = parseOcspResponse(body)

		return {
			status: parsed.status,
			source: "ocsp",
			url,
			producedAt: parsed.producedAt,
			nextUpdate: parsed.nextUpdate,
			revokedAt: parsed.revokedAt,
			responseBase64: Buffer.from(body).toString("base64"),
		}
	}

	private async viaCrl(url: string, serialNumber: string): Promise<RevocationEvidence> {
		const response = await fetch(url, {
			signal: AbortSignal.timeout(this.options.timeoutMs ?? 10_000),
		})

		if (!response.ok) {
			throw new RevocationError(
				"UNREACHABLE",
				`The CRL distribution point answered ${response.status}.`
			)
		}

		const body = new Uint8Array(await response.arrayBuffer())
		const parsed = parseCrl(body, serialNumber)

		return {
			status: parsed.status,
			source: "crl",
			url,
			producedAt: null,
			nextUpdate: parsed.nextUpdate,
			revokedAt: parsed.revokedAt,
			responseBase64: Buffer.from(body).toString("base64"),
		}
	}
}
