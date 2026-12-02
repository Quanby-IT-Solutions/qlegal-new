import { Inject, Injectable, Logger, Optional, type OnModuleInit } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import { enpProfiles, enpSigningCertificates, users } from "@repo/db/schema"
import {
	assertEncryptedPrivateKeyOpens,
	assertUsableForSigning,
	CertificateError,
	EncryptedKeyError,
	EncryptedSealSource,
	issueEnpSigningKeyMaterial,
	sealKekFromBase64,
	TrustAnchorStore,
	wrapPkcs8,
	type CertificateSummary,
	type EncryptedSigningKeyMaterial,
	type SigningKey,
} from "@repo/signing"

import { db } from "@/common/database/database.client"
import { NOTARIO_PRODUCT_NAME } from "@/common/notarial/qlegal-notarial-render-adapter"

import { certificateErrorToHttp } from "./enp-keystore"
import { splitChain } from "./seal.provider"
import { signingHostConfigFromEnv, type SigningHostConfig } from "./signing-host.config"
import { TRUST_ANCHORS } from "./signing.tokens"

/** Reissue when the custodied leaf is this close to its notAfter. */
const RENEWAL_MARGIN_MS = 30 * 24 * 60 * 60 * 1000
/** Custodied leaf lifetime from issuance. */
const LEAF_LIFETIME_MS = 2 * 365 * 24 * 60 * 60 * 1000

/** Structurally identical to qsign-signing's HeldEnpKeystore. */
export type CustodiedEnpKeystore = {
	signingKey: SigningKey
	certificate: CertificateSummary
	release: () => void
}

type CustodyConfig = {
	issuingCertPem: string
	rootCertPem: string
	issuingKeyPem: string
	keyPassphrase: string
	kek: Uint8Array
}

/**
 * Managed custody for ENP signing certificates.
 *
 * The platform issues the ENP's leaf from the Quanby Signing CA on first use
 * and keeps the private key only as AES-256-GCM ciphertext; decryption happens
 * inside `SigningKey.sign` and the plaintext is zeroized after each signature.
 * Unconfigured custody returns null so completion falls back to the
 * uploaded-.p12 path.
 */
@Injectable()
export class EnpCustodyService implements OnModuleInit {
	private readonly logger = new Logger(EnpCustodyService.name)

	constructor(@Optional() @Inject(TRUST_ANCHORS) private readonly anchors?: TrustAnchorStore) {}

	/** One boot line so a deploy can verify custody without a live ceremony. */
	onModuleInit(): void {
		try {
			const configured = this.isConfigured()
			if (configured) {
				this.logger.log("ENP certificate custody is configured. Completion needs no upload.")
				return
			}
			const { caIssuingCertPem, caRootCertPem, caIssuingKeyPem, caKeyPassphrase, enpCustodyKek } =
				this.hostConfig()
			const missing = [
				!caRootCertPem?.trim() && "SIGNING_CA_ROOT_CERT_PEM",
				!caIssuingCertPem?.trim() && "SIGNING_CA_ISSUING_CERT_PEM",
				!caIssuingKeyPem?.trim() && "SIGNING_CA_ISSUING_KEY_PEM",
				!caKeyPassphrase?.trim() && "SIGNING_CA_KEY_PASSPHRASE",
				!enpCustodyKek?.trim() && "SIGNING_ENP_CUSTODY_KEK",
			].filter(Boolean)
			this.logger.warn(
				`ENP certificate custody is NOT configured (missing ${missing.join(", ") || "nothing — check the KEK"}). ENP completion will require a .p12 on the request.`
			)
		} catch (error) {
			this.logger.warn(
				`ENP certificate custody is misconfigured: ${error instanceof Error ? error.message : "unknown error"}`
			)
		}
	}

	/** Overridable for tests; production reads the environment. */
	protected hostConfig(): SigningHostConfig {
		return signingHostConfigFromEnv()
	}

	isConfigured(): boolean {
		return this.config() !== null
	}

	/**
	 * The ENP's custodied signing material, issuing a certificate on first use
	 * (or when the stored one is revoked or inside the renewal margin).
	 * Null when custody is not configured.
	 */
	async heldKeystoreFor(enpUserId: string): Promise<CustodiedEnpKeystore | null> {
		const config = this.config()
		if (!config) return null

		const now = new Date()
		let [row] = await db
			.select()
			.from(enpSigningCertificates)
			.where(eq(enpSigningCertificates.enpUserId, enpUserId))
			.limit(1)
		if (!row || row.revokedAt || row.validUntil.getTime() - now.getTime() < RENEWAL_MARGIN_MS) {
			row = await this.issue(enpUserId, config, now)
		}

		const material: EncryptedSigningKeyMaterial = {
			certificatePem: row.certificatePem,
			chainPem: splitChain(row.chainPem),
			encryptedPrivateKey: row.encryptedPrivateKey,
			kek: config.kek,
			subject: "enp-custody",
		}
		const source = new EncryptedSealSource(material)
		const keystore = await source.load()
		try {
			const anchors = this.anchors ?? TrustAnchorStore.empty()
			assertUsableForSigning(keystore, {
				anchors,
				now,
				requireTrustedChain: anchors.isConfigured,
			})
			// The certificate check above does not touch the private key. Decrypt
			// here, before the signing transaction, so a wrong custody KEK is a
			// typed refusal instead of SEAL_FAILED inside the seal.
			assertEncryptedPrivateKeyOpens(material)
		} catch (error) {
			if (error instanceof CertificateError) {
				this.logger.warn(`Custodied ENP certificate refused: ${error.code}. ${error.message}`)
				throw certificateErrorToHttp(error)
			}
			if (error instanceof EncryptedKeyError) {
				this.logger.error(`Custodied ENP signing key could not be opened: ${error.message}`)
				throw new ORPCError("UNPROCESSABLE_CONTENT", {
					message: `${NOTARIO_PRODUCT_NAME} could not open the ENP signing key. Nothing was changed. Try again once the signing key is restored.`,
					data: { code: "ENP_CUSTODY_KEY" },
				})
			}
			throw error
		}
		return {
			signingKey: source.signingKey,
			certificate: keystore.summary,
			release: () => {},
		}
	}

	private async issue(enpUserId: string, config: CustodyConfig, now: Date) {
		const [identity] = await db
			.select({
				name: users.name,
				email: users.email,
				sealDisplayName: enpProfiles.sealDisplayName,
				rollNo: enpProfiles.rollNo,
			})
			.from(users)
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(eq(users.id, enpUserId))
			.limit(1)
		if (!identity?.email) {
			throw new Error("The ENP account was not found for certificate issuance.")
		}

		const material = issueEnpSigningKeyMaterial({
			issuingCertPem: config.issuingCertPem,
			rootCertPem: config.rootCertPem,
			encryptedIssuingKeyPem: config.issuingKeyPem,
			keyPassphrase: config.keyPassphrase,
			name: identity.sealDisplayName?.trim() || identity.name?.trim() || identity.email,
			rollNumber: identity.rollNo?.trim() || enpUserId,
			email: identity.email,
			validUntil: new Date(now.getTime() + LEAF_LIFETIME_MS),
			now,
		})
		const encryptedPrivateKey = wrapPkcs8(material.privateKeyPem, config.kek)
		const values = {
			enpUserId,
			certificatePem: material.certificatePem,
			chainPem: material.chainPem.join("\n"),
			encryptedPrivateKey,
			serialNumber: material.serialNumber,
			subject: material.subject,
			validUntil: new Date(now.getTime() + LEAF_LIFETIME_MS),
			revokedAt: null,
			updatedAt: now,
		}
		const [row] = await db
			.insert(enpSigningCertificates)
			.values(values)
			.onConflictDoUpdate({ target: enpSigningCertificates.enpUserId, set: values })
			.returning()
		if (!row) {
			throw new Error("The custodied ENP certificate could not be stored.")
		}
		this.logger.log(
			`Issued custodied ENP certificate serial=${material.serialNumber} user=${enpUserId}`
		)
		return row
	}

	private config(): CustodyConfig | null {
		const { caIssuingCertPem, caRootCertPem, caIssuingKeyPem, caKeyPassphrase, enpCustodyKek } =
			this.hostConfig()
		if (
			!caIssuingCertPem?.trim() ||
			!caRootCertPem?.trim() ||
			!caIssuingKeyPem?.trim() ||
			!caKeyPassphrase?.trim() ||
			!enpCustodyKek?.trim()
		) {
			return null
		}
		let kek: Uint8Array
		try {
			kek = sealKekFromBase64(enpCustodyKek)
		} catch {
			throw new Error("SIGNING_ENP_CUSTODY_KEK must be 32 bytes, base64-encoded")
		}
		return {
			issuingCertPem: caIssuingCertPem,
			rootCertPem: caRootCertPem,
			issuingKeyPem: caIssuingKeyPem,
			keyPassphrase: caKeyPassphrase,
			kek,
		}
	}
}
