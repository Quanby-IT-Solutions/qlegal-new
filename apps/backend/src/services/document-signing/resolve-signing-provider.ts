import type { SigningProviderId } from "./document-signing.types"

/**
 * The single point that decides which vendor handles a signing project
 * (DS-PRV-1 / F-17, F-19).
 *
 * `origin/notario-adobe` already carries a `resolveLiveSigningProvider()` whose
 * own comment concedes call sites "still call usesDocusignForLiveSigning()/
 * usesAdobeSignForLiveSigning() directly today". This replaces it: two competing
 * resolution mechanisms must not coexist.
 *
 * It reads no environment. Every input arrives as an argument so that:
 *   - DS-PRV-3 can pass the provider **stored on the document**, which is what
 *     makes flipping the switch safe in both directions (F-15); and
 *   - per-firm selection (F-19) can later supply a different source without
 *     touching a single call site.
 */

export type ResolveSigningProviderArgs = {
	/** The environment's `DOCUMENT_SIGNING_PROVIDER`, passed in by the caller. */
	configuredProvider: SigningProviderId
	/** `live` | `pre_signed`. Pre-signed is DocOnChain by construction (F-13). */
	signingMode: string | null | undefined
	/**
	 * The vendor that actually created this document, when it already exists.
	 * DS-PRV-3 persists this. When present it **wins**: existing documents follow
	 * their history, new documents follow the setting.
	 */
	storedProvider?: SigningProviderId | null
	/**
	 * Providers whose credentials currently resolve. A configured provider that
	 * cannot authenticate falls back to DocOnChain rather than failing a flow that
	 * DocOnChain could have served — this preserves today's behaviour, where
	 * `usesDocusignForLiveSigning()` is false unless DocuSign is truly configured.
	 */
	isProviderConfigured: (provider: SigningProviderId) => boolean
}

export function resolveSigningProvider(args: ResolveSigningProviderArgs): SigningProviderId {
	// An existing document is answered by its own history, before any other rule.
	// Note this deliberately ignores `signingMode`: a document's vendor is a fact,
	// not a policy, and re-deriving it is exactly the bug F-15 describes.
	if (args.storedProvider) return args.storedProvider

	// Pre-signed never leaves DocOnChain (F-13). Expressed once, here, rather than
	// as a special case repeated across callers.
	if (args.signingMode === "pre_signed") return "doconchain"

	if (args.configuredProvider === "doconchain") return "doconchain"

	return args.isProviderConfigured(args.configuredProvider) ? args.configuredProvider : "doconchain"
}
