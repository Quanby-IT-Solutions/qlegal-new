import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common"
import { isNotNull } from "drizzle-orm"

import { enpSigningCertificates } from "@repo/db/schema"
import { buildCrl, type RevokedCertificate } from "@repo/signing"

import { db } from "@/common/database/database.client"
import {
	signingHostConfigFromEnv,
	type SigningHostConfig,
} from "@/common/signing/signing-host.config"

/** How long a built CRL is reused. Revoking a certificate shows up within this window. */
export const CRL_CACHE_TTL_MS = 5 * 60 * 1000

/**
 * The CRL of the Quanby Signing CA.
 *
 * Signed by the issuing CA with the key the deployment already holds for ENP
 * custody (`SIGNING_CA_ISSUING_KEY_PEM` + `SIGNING_CA_KEY_PASSPHRASE`); no new
 * secret and no new key. The list is every custodied ENP certificate with a
 * `revokedAt`. The result is cached so a public, unauthenticated endpoint
 * cannot make each request an RSA signature and a database read.
 */
@Injectable()
export class PkiCrlService {
	private readonly logger = new Logger(PkiCrlService.name)
	private cached: { at: number; der: Uint8Array } | null = null
	private inFlight: Promise<Uint8Array> | null = null

	/** Overridable for tests; production reads the environment. */
	protected hostConfig(): SigningHostConfig {
		return signingHostConfigFromEnv()
	}

	protected now(): Date {
		return new Date()
	}

	/** DER CRL for the issuing CA. 503 when the deployment holds no CA material. */
	async issuingCaCrl(): Promise<Uint8Array> {
		const now = this.now().getTime()
		if (this.cached && now - this.cached.at < CRL_CACHE_TTL_MS) return this.cached.der
		this.inFlight ??= this.build().finally(() => {
			this.inFlight = null
		})
		return this.inFlight
	}

	private async build(): Promise<Uint8Array> {
		const { caIssuingCertPem, caIssuingKeyPem, caKeyPassphrase } = this.hostConfig()
		if (!caIssuingCertPem?.trim() || !caIssuingKeyPem?.trim() || !caKeyPassphrase?.trim()) {
			throw new ServiceUnavailableException("The certificate revocation list is not available.")
		}

		const rows = await db
			.select({
				serialNumber: enpSigningCertificates.serialNumber,
				revokedAt: enpSigningCertificates.revokedAt,
			})
			.from(enpSigningCertificates)
			.where(isNotNull(enpSigningCertificates.revokedAt))
		const revoked: RevokedCertificate[] = rows.flatMap(row =>
			row.revokedAt ? [{ serialNumber: row.serialNumber, revokedAt: row.revokedAt }] : []
		)

		const now = this.now()
		try {
			const crl = buildCrl({
				issuingCertPem: caIssuingCertPem,
				encryptedIssuingKeyPem: caIssuingKeyPem,
				keyPassphrase: caKeyPassphrase,
				revoked,
				now,
			})
			this.cached = { at: now.getTime(), der: crl.der }
			return crl.der
		} catch (error) {
			// The message can name key handling; log the class, not the detail.
			this.logger.error(
				`CRL signing failed (${error instanceof Error ? error.name : "unknown error"}).`
			)
			throw new ServiceUnavailableException("The certificate revocation list is not available.")
		}
	}
}
