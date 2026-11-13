import type { TrustAnchorStore } from "@repo/signing"

import { env } from "@/config/env.config"

export type SigningHostConfig = {
	nodeEnv: "development" | "production" | "test"
	trustAnchorsBundle?: string
	trustAnchorsPem?: string
	sealP12Base64?: string
	sealPassphrase?: string
	sealKek?: string
	sealCertificatePem?: string
	sealChainPem?: string
	sealEncryptedPrivateKey?: string
	caIssuingCertPem?: string
	caRootCertPem?: string
	caIssuingKeyPem?: string
	caKeyPassphrase?: string
	enpCustodyKek?: string
}

export function signingHostConfigFromEnv(): SigningHostConfig {
	return {
		nodeEnv: env.NODE_ENV,
		trustAnchorsBundle: env.SIGNING_TRUST_ANCHORS_BUNDLE,
		trustAnchorsPem: env.SIGNING_TRUST_ANCHORS_PEM,
		sealP12Base64: env.SIGNING_SEAL_P12_BASE64,
		sealPassphrase: env.SIGNING_SEAL_PASSPHRASE,
		sealKek: env.SIGNING_SEAL_KEK,
		sealCertificatePem: env.SIGNING_SEAL_CERTIFICATE_PEM,
		sealChainPem: env.SIGNING_SEAL_CHAIN_PEM,
		sealEncryptedPrivateKey: env.SIGNING_SEAL_ENCRYPTED_PRIVATE_KEY,
		caIssuingCertPem: env.SIGNING_CA_ISSUING_CERT_PEM,
		caRootCertPem: env.SIGNING_CA_ROOT_CERT_PEM,
		caIssuingKeyPem: env.SIGNING_CA_ISSUING_KEY_PEM,
		caKeyPassphrase: env.SIGNING_CA_KEY_PASSPHRASE,
		enpCustodyKek: env.SIGNING_ENP_CUSTODY_KEK,
	}
}

/** True when at least one trust anchor is loaded. Unset anchors refuse notarial acts. */
export function notarialAnchorsConfigured(anchors: TrustAnchorStore): boolean {
	return anchors.isConfigured
}
