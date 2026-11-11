import {
	assertEncryptedKeyMatchesCertificate,
	EncryptedSealSource,
	EnvCertificateSource,
	sealKekFromBase64,
	type CertificateSource,
} from "@repo/signing"

import type { SigningHostConfig } from "./signing-host.config"

const PRODUCTION_P12_REFUSAL =
	"SIGNING_SEAL_P12_BASE64 is not allowed when NODE_ENV=production. Configure SIGNING_SEAL_KEK and the encrypted seal material."

/**
 * Refuse a raw PKCS#12 seal in production.
 * The message names the variable only. It never includes the value.
 */
export function assertSealEnvAllowed(config: SigningHostConfig): void {
	if (config.nodeEnv === "production" && config.sealP12Base64?.trim()) {
		throw new Error(PRODUCTION_P12_REFUSAL)
	}
}

function encryptedMaterialReady(config: SigningHostConfig): boolean {
	return Boolean(
		config.sealKek?.trim() &&
		config.sealCertificatePem?.trim() &&
		config.sealEncryptedPrivateKey?.trim()
	)
}

/**
 * Organization seal for this process.
 *
 * Unconfigured is null. Non-production may use a PKCS#12 env seal.
 * A KEK plus encrypted material uses EncryptedSealSource. A present seal
 * that cannot be opened fails boot, and the error carries no secret.
 */
export async function createOrgSealSource(
	config: SigningHostConfig
): Promise<CertificateSource | null> {
	assertSealEnvAllowed(config)

	if (encryptedMaterialReady(config)) {
		const kek = config.sealKek ?? ""
		const certificatePem = config.sealCertificatePem ?? ""
		const encryptedPrivateKey = config.sealEncryptedPrivateKey ?? ""
		let material
		try {
			material = {
				certificatePem,
				chainPem: splitChain(config.sealChainPem),
				encryptedPrivateKey,
				kek: sealKekFromBase64(kek),
			}
			await assertEncryptedKeyMatchesCertificate(material)
		} catch (error) {
			throw new Error(sealBootMessage(error))
		}
		return new EncryptedSealSource(material)
	}

	const p12Base64 = config.sealP12Base64?.trim() ?? ""
	if (!p12Base64) return null

	const source = new EnvCertificateSource(p12Base64, config.sealPassphrase ?? "")
	try {
		await source.load()
	} catch (error) {
		throw new Error(sealBootMessage(error))
	}
	return source
}

/** Boot failure text. Drops anything that might echo key material. */
export function sealBootMessage(error: unknown): string {
	const detail =
		error instanceof Error && !looksLikeSecret(error.message)
			? error.message
			: "The organization seal could not be opened."
	return `Organization seal is configured but cannot be opened. ${detail}`
}

function looksLikeSecret(message: string): boolean {
	return message.includes("BEGIN ") || message.length > 500
}

/**
 * One PEM string may carry several certificates. node-forge reads one
 * certificate per chain element, so each block has to be its own entry.
 * Same split as qsign's splitChain. @repo/signing does not export it.
 */
export function splitChain(chainPem: string | undefined): string[] {
	if (!chainPem?.trim()) return []
	return chainPem
		.split(/(?=-----BEGIN CERTIFICATE-----)/)
		.map(block => block.trim())
		.filter(block => block.startsWith("-----BEGIN CERTIFICATE-----"))
}
