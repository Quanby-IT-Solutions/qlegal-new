import forge from "node-forge"

import { CertificateError, type ParsedKeystore } from "./types.js"

/**
 * The CA certificates a deployment trusts.
 *
 * Configured, never hardcoded: a PH-government deployment trusts the PNPKI
 * root and the Government Signing CA, another deployment trusts something
 * else, and a test trusts a fixture CA. Baking one CA into the package would
 * make it that CA's package.
 *
 * An empty store is a real configuration — it means "do not assert trust" —
 * and is reported by {@link TrustAnchorStore.isConfigured} so a caller can
 * say "signature intact, chain untrusted" rather than silently claiming the
 * chain was verified.
 */
export class TrustAnchorStore {
	private readonly caStore: forge.pki.CAStore
	private readonly count: number

	private constructor(certificates: forge.pki.Certificate[]) {
		this.caStore = forge.pki.createCaStore(certificates)
		this.count = certificates.length
	}

	/**
	 * Build a store from PEM text.
	 *
	 * Accepts one concatenated bundle or separate strings, because both are how
	 * CA chains are actually distributed. A PEM that does not parse is a
	 * configuration error and throws at construction — failing at boot is much
	 * better than discovering it at the first signature.
	 */
	static fromPem(sources: readonly string[]): TrustAnchorStore {
		const certificates: forge.pki.Certificate[] = []

		for (const source of sources) {
			const blocks = source.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g)
			if (!blocks || blocks.length === 0) {
				if (source.trim().length === 0) continue
				throw new Error("Trust anchor configuration contains no PEM certificate block")
			}
			for (const block of blocks) {
				certificates.push(forge.pki.certificateFromPem(block))
			}
		}

		return new TrustAnchorStore(certificates)
	}

	/** An explicitly empty store: trust is not asserted. */
	static empty(): TrustAnchorStore {
		return new TrustAnchorStore([])
	}

	/** False when no anchors are configured, so callers can report honestly. */
	get isConfigured(): boolean {
		return this.count > 0
	}

	/** How many anchors are loaded. For the settings page's status display. */
	get anchorCount(): number {
		return this.count
	}

	/**
	 * The anchor that issued the given certificate, as PEM.
	 *
	 * OCSP identifies a certificate by its ISSUER's name and key hashes, so a
	 * revocation check is impossible without the issuer — and a leaf's own
	 * keystore frequently ships without it. The configured anchors are the one
	 * place the issuer is reliably available.
	 */
	findIssuerPem(leafPem: string): string | null {
		try {
			const leaf = forge.pki.certificateFromPem(leafPem)
			const issuer = this.caStore.getIssuer(leaf)
			return issuer ? forge.pki.certificateToPem(issuer) : null
		} catch {
			return null
		}
	}

	/**
	 * Verify a leaf (plus any intermediates it shipped with) chains to an anchor.
	 *
	 * Returns `false` rather than throwing: "untrusted" is an ordinary answer
	 * that the caller turns into a specific refusal reason, and forge raises for
	 * several unrelated structural problems that would otherwise be
	 * indistinguishable from a trust failure.
	 */
	verifyChain(leafPem: string, intermediatePems: readonly string[] = []): boolean {
		if (!this.isConfigured) return false

		try {
			const chain = [
				forge.pki.certificateFromPem(leafPem),
				...intermediatePems.map(pem => forge.pki.certificateFromPem(pem)),
			]
			return forge.pki.verifyCertificateChain(this.caStore, chain)
		} catch {
			return false
		}
	}
}

/**
 * Everything that must hold before a keystore may produce a signature.
 *
 * Order matters and is asserted by the spec: validity before trust before key
 * usage, so a signer with an expired certificate is told it expired rather
 * than that it is untrusted — the second is true but useless.
 *
 * `requireTrustedChain: false` is the single-deployment escape hatch for an
 * instance that has not configured anchors yet. It does not skip the check; it
 * downgrades an untrusted chain from a refusal to a reported fact, which is
 * what `chainTrusted` in the result is for.
 */
export function assertUsableForSigning(
	keystore: ParsedKeystore,
	options: { anchors: TrustAnchorStore; now?: Date; requireTrustedChain?: boolean }
): { chainTrusted: boolean } {
	const now = options.now ?? new Date()
	const { summary } = keystore

	if (now < summary.validFrom) {
		throw new CertificateError(
			"NOT_YET_VALID",
			`This certificate is not valid until ${summary.validFrom.toISOString()}.`
		)
	}

	if (now > summary.validTo) {
		throw new CertificateError(
			"EXPIRED",
			`This certificate expired on ${summary.validTo.toISOString()}.`
		)
	}

	if (!summary.allowsDigitalSignature) {
		throw new CertificateError(
			"WRONG_KEY_USAGE",
			"This certificate's key usage does not permit digital signatures. Use your signing certificate, not an authentication or encryption one."
		)
	}

	const chainTrusted = options.anchors.verifyChain(keystore.certificatePem, keystore.chainPem)

	if (!chainTrusted && (options.requireTrustedChain ?? true)) {
		throw new CertificateError(
			"UNTRUSTED_CHAIN",
			options.anchors.isConfigured
				? "This certificate does not chain to a trusted certificate authority."
				: "No trusted certificate authorities are configured for this deployment, so certificate trust cannot be verified."
		)
	}

	return { chainTrusted }
}
