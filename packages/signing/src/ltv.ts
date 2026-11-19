import { addDocumentTimestamp } from "./document-timestamp.js"
import { addDocumentSecurityStore, certificatePemToDer, type ValidationMaterial } from "./dss.js"
import { addSignatureTimestamp } from "./embed-timestamp.js"
import { diagnosticText } from "./redact-diagnostic.js"
import { TimestampError, type TimestampAuthority } from "./timestamp.js"
import { CertificateError } from "./types.js"

/**
 * The PAdES baseline levels, weakest first.
 *
 * Reported rather than assumed. A deployment that has configured a TSA still
 * produces B-B when the authority is unreachable and the policy is to proceed,
 * and the only honest thing to do with that is say so — hence
 * {@link PadesArchiver.level}, which is computed from what actually happened
 * rather than from what was configured.
 */
export type PadesLevel = "B-B" | "B-T" | "B-LT" | "B-LTA"

/**
 * What an unreachable or refusing timestamp authority means.
 *
 * `proceed` (the default) keeps the notarial act: the document is already
 * signed by the time a timestamp is attempted. The level drops and the reason
 * is recorded.
 *
 * `refuse`, when set explicitly, throws. The signing transaction rolls the
 * seal back. That is the pre-existing behaviour for a deployment that must
 * not emit a package below the level it asked for.
 */
export type TsaOutagePolicy = "refuse" | "proceed"

export type PadesArchiverOptions = {
	/**
	 * Null disables every step. The archiver becomes a pass-through and the
	 * result stays exactly what it is today, which is what makes this whole
	 * mechanism safe to ship unconfigured.
	 */
	tsa: TimestampAuthority | null
	policy: TsaOutagePolicy
	/** DER CRLs to embed. Ours comes from the issuing CA the platform already holds. */
	crls?: readonly Uint8Array[]
	/** DER OCSP responses to embed, when a responder was consulted. */
	ocspResponses?: readonly Uint8Array[]
	/**
	 * False when the document must not be extended by an incremental update —
	 * in practice, an encrypted one. See {@link PadesArchiver.archive}.
	 */
	allowArchive?: boolean
	/**
	 * True when a CRL or OCSP fetch was attempted and produced nothing.
	 * Certificates may still be embedded, but the package must not claim B-LT.
	 */
	revocationGap?: boolean
	/** Failures already known before the first timestamp, such as a CRL that would not build. */
	notes?: readonly string[]
	/** The package is PDF/A: the document timestamp widget is written with PDF/A flags. */
	pdfa?: boolean
}

/**
 * Raises a freshly signed PDF from B-B towards B-LTA.
 *
 * ## Why this is a stateful object and not three functions
 *
 * The level a document reaches is a property of its WEAKEST signature, so
 * nothing can judge it until every signature has been through the process. A
 * package with a timestamped ENP signature and an untimestamped platform seal
 * is not B-T, and a caller that asked per signature would have to keep that
 * bookkeeping itself. The archiver keeps it instead, and answers one question
 * at the end: {@link level}.
 *
 * ## Why the order of calls is forced
 *
 * {@link timestampSignature} must run after each signature and BEFORE the next
 * one. A signature timestamp rewrites the `/Contents` of the signature it
 * belongs to; any later signature covers those bytes. Timestamping an earlier
 * signature after a later one has been applied would therefore invalidate the
 * later one. Padding keeps the file's length identical, so doing it in the
 * right order disturbs nothing.
 *
 * {@link archive} runs once, last, after every signature exists.
 */
export class PadesArchiver {
	private readonly tsa: TimestampAuthority | null
	private readonly policy: TsaOutagePolicy
	private readonly crls: readonly Uint8Array[]
	private readonly ocspResponses: readonly Uint8Array[]
	private readonly archiveAllowed: boolean

	private requested = 0
	private obtained = 0
	private dssAdded = false
	private documentTimestamped = false
	/**
	 * Set once the authority has failed. The remaining steps are then skipped
	 * rather than retried: each attempt costs a full network timeout while the
	 * signing transaction holds its lock, and the second answer would be the
	 * first one again.
	 */
	private authorityFailed = false
	private readonly revocationGap: boolean
	private readonly pdfa: boolean
	private readonly recorded: string[] = []

	constructor(options: PadesArchiverOptions) {
		this.tsa = options.tsa
		this.policy = options.policy
		this.crls = options.crls ?? []
		this.ocspResponses = options.ocspResponses ?? []
		this.archiveAllowed = options.allowArchive ?? true
		this.revocationGap = options.revocationGap ?? false
		this.pdfa = options.pdfa ?? false
		for (const note of options.notes ?? []) {
			const clean = note.trim()
			if (clean) this.recorded.push(clean)
		}
	}

	/** True when this archiver can do anything at all. */
	get enabled(): boolean {
		return this.tsa !== null
	}

	/**
	 * `refuse` fails the seal. `proceed` (the default) keeps the signed bytes
	 * and reports the lower level.
	 */
	get refuses(): boolean {
		return this.policy === "refuse"
	}

	/**
	 * The level the document actually reached.
	 *
	 * A single missed signature timestamp drops the whole package to B-B,
	 * because a reader validating the untimestamped signature has only a
	 * self-asserted clock to go on — which is precisely the state B-T exists to
	 * leave behind.
	 */
	get level(): PadesLevel {
		if (!this.tsa || this.requested === 0 || this.obtained < this.requested) return "B-B"
		// A validation store without a revocation answer is not B-LT.
		if (!this.dssAdded || this.revocationGap) return "B-T"
		if (!this.documentTimestamped) return "B-LT"
		return "B-LTA"
	}

	/**
	 * Everything that was skipped and why, for the audit row and the log.
	 *
	 * The first line is the level this attempt actually reached, so a reader of
	 * `padesNotes` does not have to join them to the separate level field.
	 */
	get notes(): readonly string[] {
		if (this.recorded.length === 0) return this.recorded
		return [`Reached PAdES ${this.level}.`, ...this.recorded]
	}

	/**
	 * Record a step the caller caught outside this archiver.
	 *
	 * No-op when this step already has a note, so a failure recorded in
	 * {@link handle} is not written twice.
	 */
	noteStepFailure(step: string, error: unknown): void {
		const marker = `The ${step} failed`
		if (this.recorded.some(note => note.startsWith(marker))) return
		const name = error instanceof Error ? error.name : "unknown"
		this.record(`${marker} (${name}): ${describe(error)}.`)
	}

	/**
	 * Timestamp the signature that was just appended.
	 *
	 * Returns the bytes to carry forward — the input unchanged when no
	 * timestamp was obtained, so a caller never has to branch on success.
	 */
	async timestampSignature(pdf: Uint8Array): Promise<Uint8Array> {
		if (!this.tsa) return pdf
		this.throwIfRevocationRefused()
		this.requested += 1

		if (this.authorityFailed) {
			this.record("Signature timestamp skipped: the timestamp authority already failed.")
			return pdf
		}

		try {
			const { bytes } = await addSignatureTimestamp(pdf, this.tsa)
			this.obtained += 1
			return bytes
		} catch (error) {
			return this.handle(error, pdf, "signature timestamp")
		}
	}

	/**
	 * Embed validation material and seal the result with a document timestamp.
	 *
	 * ## Why the DSS goes in even when the timestamps did not
	 *
	 * The certificate chain and the CRL are useful on their own: they let a
	 * reader check the signature offline years from now without reaching a
	 * endpoint that may no longer exist. That is worth having at B-B, so it is
	 * not made conditional on the authority being up. It simply does not raise
	 * the level — {@link level} still reports B-B, because a DSS over an
	 * untimestamped signature is not B-LT.
	 *
	 * ## Why an encrypted document is left alone
	 *
	 * `allowArchive: false` skips both steps. A DSS is an incremental update
	 * carrying new streams, and in an encrypted document every stream must be
	 * encrypted with the file's key. Writing plaintext streams into one would
	 * produce a store no reader can parse — a corrupt file that still looks
	 * signed. Signature timestamps are exempt and still apply, because a
	 * signature's `/Contents` is never encrypted.
	 */
	async archive(
		pdf: Uint8Array,
		input: { certificatePems: readonly string[] }
	): Promise<Uint8Array> {
		if (!this.tsa) return pdf
		this.throwIfRevocationRefused()

		if (!this.archiveAllowed) {
			this.record(
				"Validation material and document timestamp skipped: the package is encrypted, and an incremental update cannot carry encrypted streams."
			)
			return pdf
		}

		let bytes = pdf
		const material = validationMaterialFrom({
			certificatePems: input.certificatePems,
			crls: this.crls,
			ocspResponses: this.ocspResponses,
		})

		if (materialIsEmpty(material)) {
			this.record("Validation material skipped: no certificates or revocation answers to embed.")
		} else {
			try {
				bytes = addDocumentSecurityStore(bytes, material)
				this.dssAdded = true
			} catch (error) {
				// Under refuse the seal rolls back. Under proceed the document
				// stays as it was and the note says why the level is lower.
				if (this.policy === "refuse") throw error
				this.record(`The validation material (DSS) failed: ${describe(error)}.`)
			}
		}

		if (this.authorityFailed) {
			this.record("Document timestamp skipped: the timestamp authority already failed.")
			return bytes
		}

		try {
			const stamped = await addDocumentTimestamp(bytes, this.tsa, { pdfa: this.pdfa })
			this.documentTimestamped = true
			return stamped.bytes
		} catch (error) {
			return this.handle(error, bytes, "document timestamp")
		}
	}

	/**
	 * Keep the signed bytes when a long-term-validation step fails and the
	 * policy is `proceed`.
	 *
	 * A {@link TimestampError} is an outage and marks the authority failed, so
	 * the remaining steps stop trying. A {@link CertificateError} is a
	 * structural problem with this document and says nothing about the
	 * authority, so the next signature is still attempted. Any other throw is
	 * the same kind of failure under `proceed`: the signature is already on
	 * the file.
	 *
	 * `refuse` throws. The signing transaction rolls back, as it did before
	 * the degrade path existed.
	 */
	private handle(error: unknown, fallback: Uint8Array, step: string): Uint8Array {
		if (this.policy === "refuse") {
			if (error instanceof TimestampError) this.authorityFailed = true
			throw error
		}
		if (error instanceof TimestampError) this.authorityFailed = true
		const code =
			error instanceof TimestampError || error instanceof CertificateError
				? error.code
				: error instanceof Error
					? error.name
					: "unknown"
		this.record(`The ${step} failed (${code}): ${describe(error)}.`)
		return fallback
	}

	/** A CRL/OCSP gap under `refuse` is a seal failure, not a lower level. */
	private throwIfRevocationRefused(): void {
		if (this.policy !== "refuse" || !this.revocationGap) return
		const note =
			this.recorded.find(line => /crl|revocation/i.test(line)) ??
			"Revocation material could not be obtained."
		throw new Error(note)
	}

	private record(note: string): void {
		this.recorded.push(note)
	}
}

/**
 * Collect certificates and revocation answers into the shape a DSS wants.
 *
 * Certificates are de-duplicated by their DER bytes: the ENP leaf and the
 * platform seal are issued by the same CA, so the chains overlap, and storing
 * the issuing certificate twice would bloat every archived document for no
 * gain. A PEM that will not parse is dropped rather than thrown on — one bad
 * chain entry must not cost the document its whole validation store.
 */
export function validationMaterialFrom(input: {
	certificatePems: readonly string[]
	crls?: readonly Uint8Array[]
	ocspResponses?: readonly Uint8Array[]
}): ValidationMaterial {
	const seen = new Set<string>()
	const certificates: Uint8Array[] = []

	for (const pem of input.certificatePems) {
		if (!pem?.trim()) continue
		let der: Uint8Array
		try {
			der = certificatePemToDer(pem)
		} catch {
			continue
		}
		const key = Buffer.from(der).toString("base64")
		if (seen.has(key)) continue
		seen.add(key)
		certificates.push(der)
	}

	return {
		certificates,
		ocspResponses: [...(input.ocspResponses ?? [])],
		crls: [...(input.crls ?? [])],
	}
}

function materialIsEmpty(material: ValidationMaterial): boolean {
	return material.certificates.length + material.ocspResponses.length + material.crls.length === 0
}

function describe(error: unknown): string {
	return diagnosticText(error)
}
