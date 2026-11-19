import { Injectable, Logger, Optional } from "@nestjs/common"

import {
	diagnosticText,
	HttpTimestampAuthority,
	PadesArchiver,
	type TimestampAuthority,
} from "@repo/signing"

import { PkiCrlService } from "@/modules/v1/pki/pki-crl.service"

import { signingHostConfigFromEnv, type SigningHostConfig } from "./signing-host.config"

/**
 * Applied when the host config carries no explicit value, which in practice
 * means a test built it from `{ nodeEnv }`. env.config's zod schema is
 * authoritative for the running process; these mirror it, and
 * `pades-ltv.service.spec.ts` asserts the two agree.
 */
export const TSA_FALLBACKS = { timeoutMs: 5_000, outagePolicy: "proceed" } as const

/**
 * PAdES long-term validation for the notarial seal.
 *
 * Unconfigured (`SIGNING_TSA_URL` unset) this service hands out a
 * pass-through archiver and nothing about the sealed package changes. That is
 * the shipped default, and it is what makes the feature safe to deploy before
 * a timestamp authority has been chosen.
 *
 * Configured, it supplies the two things the package layer cannot get for
 * itself: an RFC 3161 client, and the CRL of the Quanby Signing CA to embed
 * alongside the certificate chain. The CRL is read from {@link PkiCrlService},
 * which builds and caches it from CA material the process already holds — no
 * network call and no new secret.
 */
@Injectable()
export class PadesLtvService {
	private readonly logger = new Logger(PadesLtvService.name)

	constructor(@Optional() private readonly crl?: PkiCrlService) {}

	/** Overridable for tests; production reads the environment. */
	protected hostConfig(): SigningHostConfig {
		return signingHostConfigFromEnv()
	}

	/** True when a timestamp authority is configured. */
	configured(): boolean {
		return Boolean(this.hostConfig().tsaUrl?.trim())
	}

	/**
	 * The CRL to embed, read before the signing transaction opens.
	 *
	 * Deliberately called from the seal's `prepare` step and never from inside
	 * the transaction: this takes a pool connection, and the transaction already
	 * holds the ceremony lock (QUA-633). Best effort — a CRL that cannot be
	 * built means the document is archived without one, not that the
	 * notarization fails.
	 */
	async revocationMaterial(): Promise<{ crls: Uint8Array[]; note: string | null }> {
		if (!this.configured() || !this.crl) return { crls: [], note: null }
		try {
			return { crls: [await this.crl.issuingCaCrl()], note: null }
		} catch (error) {
			const reason = diagnosticText(error)
			this.logger.warn(
				`The Quanby Signing CA CRL could not be built, so the sealed package will carry no revocation answer: ${reason}`
			)
			return {
				crls: [],
				note: `CRL step failed: ${reason || "unknown error"}`,
			}
		}
	}

	/**
	 * An archiver for one package.
	 *
	 * `encrypted` suppresses the incremental-update steps: an encrypted PDF's
	 * streams must be encrypted with the file key, which a DSS written as plain
	 * objects would not be. Signature timestamps still apply there.
	 */
	createArchiver(input: {
		crls?: readonly Uint8Array[]
		encrypted?: boolean
		/** A CRL/OCSP step that already failed, before this archiver existed. */
		notes?: readonly string[]
		revocationGap?: boolean
		/** The package is the PDF/A Supreme Court copy: PDF/A flags on the document timestamp. */
		pdfa?: boolean
	}): PadesArchiver {
		const config = this.hostConfig()
		const url = config.tsaUrl?.trim()

		return new PadesArchiver({
			tsa: url ? this.authority(url, config.tsaTimeoutMs ?? TSA_FALLBACKS.timeoutMs) : null,
			policy: config.tsaOutagePolicy ?? TSA_FALLBACKS.outagePolicy,
			crls: input.crls ?? [],
			allowArchive: !input.encrypted,
			notes: input.notes,
			revocationGap: input.revocationGap,
			pdfa: input.pdfa,
		})
	}

	/** Seam for tests, which must not reach a network. */
	protected authority(url: string, timeoutMs: number): TimestampAuthority {
		return new HttpTimestampAuthority(url, { timeoutMs })
	}
}
