import * as signpdfModule from "@signpdf/signpdf"

import { addEncryptedSignaturePlaceholder, pdfDeclaresEncryption } from "./encrypted-placeholder.js"
import { SessionKeystoreSource } from "./keystore-custody.js"
import { PdfSanitizeError, sanitizePdfForSigning } from "./pdf-sanitize.js"
import { copyPreviousTrailerId, resolvePlaceholder } from "./plain-placeholder.js"
import { SigningKeySigner } from "./signing-key-signer.js"
import { keystoreSigningKey } from "./signing-key.js"
import { CertificateError, type CertificateSummary, type SigningKey } from "./types.js"

type PdfSigner = {
	sign: (pdf: Buffer, signer: unknown, signingTime?: Date) => Promise<Buffer>
}

/**
 * `@signpdf` ships CommonJS behind an ESM interop wrapper, and how deeply the
 * value is nested depends on who does the interop: a bundler hands back
 * `{ default: x }`, plain Node hands back `x`, and jest's CJS transform hands
 * back something else again.
 *
 * Resolved LAZILY, inside the call, rather than at module scope. Resolving
 * eagerly made importing this module throw wherever the interop differed,
 * which took down every test suite that merely imports the signing service —
 * a packaging detail must not be able to break unrelated code at import time.
 */
function resolveSigner(): PdfSigner {
	const candidates = [
		signpdfModule as unknown,
		(signpdfModule as unknown as { default?: unknown }).default,
		(signpdfModule as unknown as { default?: { default?: unknown } }).default?.default,
	]
	for (const candidate of candidates) {
		if (candidate && typeof (candidate as PdfSigner).sign === "function") {
			return candidate as PdfSigner
		}
	}
	throw new Error("@signpdf/signpdf did not expose a signer")
}

/**
 * ETSI PAdES subfilter.
 *
 * `ETSI.CAdES.detached` is what makes the result a PAdES signature rather than
 * a plain PDF one: it declares the embedded CMS as a CAdES-conformant detached
 * signature, which is the baseline every PAdES level (B-B → B-LTA) builds on.
 * The older `adbe.pkcs7.detached` would produce a valid signature that is not
 * PAdES, and the spec asks for PAdES.
 */
const PADES_SUBFILTER = "ETSI.CAdES.detached"

/**
 * Bytes reserved in `/Contents` for the signature.
 *
 * The placeholder has to be written before the CMS exists, so its size is
 * fixed up front and the real signature is padded into it. 16 KB is generous
 * for an RSA-2048 signature plus its certificate chain and leaves room for the
 * timestamp token SC3 adds, so B-T does not need a different reservation.
 */
const SIGNATURE_LENGTH = 16384

export type PadesSignatureResult = {
	/** The signed PDF: the input plus an incremental update. */
	bytes: Uint8Array
	/** Byte range the signature covers, as written into the signature dictionary. */
	byteRange: number[]
	/** When the signature claims to have been made (server clock; SC3 adds a TSA). */
	signingTime: Date
	/**
	 * The document as it was immediately before the signature was appended.
	 *
	 * Equals the caller's input unless this was the first signature, in which
	 * case the document was re-saved with a classic cross-reference table so the
	 * incremental placeholder could extend it — see {@link sanitizePdfForSigning}.
	 */
	normalizedInput: Uint8Array
}

export type PadesSignatureOptions = {
	/** The PDF to sign — already merged and stamped (see Flow A). */
	pdf: Uint8Array
	/**
	 * The signing identity. When omitted, `p12` and `passphrase` build one
	 * through `SessionKeystoreSource`. Both paths sign the same way.
	 */
	signingKey?: SigningKey
	/** PKCS#12 bytes, for callers that still hold a session keystore. */
	p12?: Uint8Array
	passphrase?: string
	/** Shown in the signature dictionary; appears in a reader's signature panel. */
	reason?: string
	location?: string
	/** The signer's name as it should appear. Defaults to the certificate's CN. */
	name?: string
	contactInfo?: string
	certificate: CertificateSummary
	/**
	 * The PDF is already password-protected (qpdf AES-256, classic cross-reference table)
	 * and this is its open password. Sanitizing is skipped (it would refuse an encrypted
	 * file, and re-saving would drop the encryption): the caller sanitizes BEFORE it
	 * encrypts. The placeholder encrypts its strings and keeps `/Encrypt` and `/ID` in the
	 * new trailer, so the signed file still asks for the password.
	 */
	encryption?: { password: string }
	/**
	 * The document is PDF/A (QLegal trial, QSIGN_PDFA_ENABLED). The new trailer then carries
	 * the file identifier, which PDF/A requires and the plain placeholder leaves out. Absent or
	 * false: the bytes are exactly what they were before this option existed.
	 */
	pdfa?: boolean
}

/**
 * Apply a PAdES-B-B signature to a PDF.
 *
 * ## What this produces
 *
 * An incremental update appended to the input: a signature dictionary with
 * `/ByteRange` and `/Contents`, holding a detached CMS SignedData over
 * everything except `/Contents` itself. Any conformant reader (Acrobat, the EU
 * DSS validator, `pdfsig`) can verify it against the signer's certificate.
 *
 * ## Why the input must already be final
 *
 * The signature covers the bytes it is applied to. Anything added afterwards —
 * a merged signature image, a stamped footer — lands outside the signed range
 * and makes the signature report as "covering an earlier revision". That is
 * why Flow A fixes the order: merge, then stamp, THEN sign, then seal. The
 * seal (`content_hash`) is recomputed on the output of this function so the
 * hash describes exactly the bytes a recipient downloads.
 *
 * ## B-B, not B-T
 *
 * `signingTime` here is the server's clock, which is a claim rather than
 * evidence. SC3 adds the RFC 3161 timestamp that turns the claim into proof
 * and the level into B-T; the reserved `/Contents` space already accounts for
 * that token so no re-placeholdering is needed.
 */
export async function signPdfPades(options: PadesSignatureOptions): Promise<PadesSignatureResult> {
	const signingTime = new Date()
	const signingKey = await resolveSigningKey(options)
	const signerName = options.name ?? options.certificate.subjectCommonName ?? "Signer"

	let placeheld: Buffer
	let normalized: Uint8Array
	try {
		const placeholderOptions = {
			reason: options.reason ?? "Document signed in Qsign",
			contactInfo: options.contactInfo ?? "",
			name: signerName,
			location: options.location ?? "",
			// `@signpdf/placeholder-plain` already writes `/M` from this date
			// (`D:YYYYMMDDHHmmSSZ`). The same instant is what the result reports.
			signingTime,
			signatureLength: SIGNATURE_LENGTH,
			subFilter: PADES_SUBFILTER,
		}
		if (options.encryption) {
			if (!pdfDeclaresEncryption(options.pdf)) {
				throw new Error("encryption was requested but the PDF is not encrypted")
			}
			normalized = options.pdf
			placeheld = addEncryptedSignaturePlaceholder({
				pdfBuffer: Buffer.from(normalized),
				password: options.encryption.password,
				...placeholderOptions,
			})
		} else {
			normalized = (await sanitizePdfForSigning(options.pdf)).bytes
			placeheld = resolvePlaceholder()({
				pdfBuffer: Buffer.from(normalized),
				...placeholderOptions,
			})
			if (options.pdfa) placeheld = copyPreviousTrailerId(placeheld)
		}
	} catch (error) {
		// A PDF this cannot take a placeholder for is a PDF we must not claim to
		// have signed. Surfaced as a signing failure, never swallowed. The message
		// is for the user; the parser's own wording stays on `cause`.
		if (error instanceof PdfSanitizeError) throw error
		throw new PdfSanitizeError("PDF_UNUSUAL_STRUCTURE", { cause: error })
	}

	const signer = new SigningKeySigner(signingKey)

	let signed: Buffer
	try {
		signed = await resolveSigner().sign(placeheld, signer, signingTime)
	} catch (error) {
		if (error instanceof CertificateError) throw error
		const message = error instanceof Error ? error.message : ""
		// A bad passphrase surfaces from the keystore parse inside the signer.
		if (/invalid password|mac could not be verified|authenticat/i.test(message)) {
			throw new CertificateError("WRONG_PASSWORD", "That password does not open this keystore.")
		}
		throw error
	}

	return {
		bytes: new Uint8Array(signed),
		byteRange: readByteRange(signed),
		signingTime,
		// The exact bytes the signature was applied over. On a first signature
		// this is the normalised document rather than the caller's input, and the
		// caller needs it: the seal must describe what was actually signed.
		normalizedInput: normalized,
	}
}

/**
 * Read the `/ByteRange` the signature was written with.
 *
 * Recorded on the `digital_signatures` row so a verifier can be pointed at
 * exactly what the signature covers without re-parsing the document, and so a
 * later augmentation (SC5/SC6) can tell whether it is extending the revision
 * it thinks it is.
 */
function readByteRange(pdf: Buffer): number[] {
	// The LAST match, scanning the whole file: a countersigned document carries
	// one ByteRange per revision and the newest is the one just written. A tail
	// window would not do — `/Contents` alone reserves 32 KB of hex, so the
	// dictionary sits well before the end of the file.
	const text = pdf.toString("latin1")
	const pattern = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g
	let last: RegExpExecArray | null = null
	for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
		last = match
	}
	if (!last) return []
	return [Number(last[1]), Number(last[2]), Number(last[3]), Number(last[4])]
}

async function resolveSigningKey(options: PadesSignatureOptions): Promise<SigningKey> {
	if (options.signingKey) return options.signingKey
	if (options.p12) {
		return keystoreSigningKey(new SessionKeystoreSource(options.p12, options.passphrase ?? ""))
	}
	throw new CertificateError("MALFORMED", "A signing key or a PKCS#12 keystore is required.")
}
