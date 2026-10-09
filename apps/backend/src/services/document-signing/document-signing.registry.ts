import { env } from "@/config/env.config"

import { type DocumentSigningProvider, type SigningProviderId } from "./document-signing.types"
import { resolveSigningProvider } from "./resolve-signing-provider"

/**
 * Resolves the active provider for a project (DS-PRV-1).
 *
 * Deliberately a class rather than loose functions so call sites inject it
 * (DS-PRV-2) instead of importing an env-reading helper — which is how the
 * boolean-per-vendor sprawl started (F-16).
 */
export class DocumentSigningRegistry {
	private readonly byId: Map<SigningProviderId, DocumentSigningProvider>

	constructor(providers: DocumentSigningProvider[]) {
		this.byId = new Map(providers.map(p => [p.id, p]))
	}

	get(id: SigningProviderId): DocumentSigningProvider {
		const provider = this.byId.get(id)
		if (!provider) {
			// Reached when a document was created by a vendor whose adapter is not
			// present — an explicit, actionable failure rather than a misrouted call
			// to whichever vendor happens to be configured now (F-15).
			throw new Error(
				`No signing provider is registered for "${id}". A document created with it cannot be ` +
					`resolved until that provider is configured.`
			)
		}
		return provider
	}

	/**
	 * Pick the provider for a project. `storedProvider` wins when present, so
	 * existing documents follow their history and only new work follows the
	 * setting (DS-PRV-3 supplies it).
	 */
	resolve(args: {
		signingMode: string | null | undefined
		storedProvider?: SigningProviderId | null
	}): DocumentSigningProvider {
		const id = resolveSigningProvider({
			configuredProvider: env.DOCUMENT_SIGNING_PROVIDER as SigningProviderId,
			signingMode: args.signingMode,
			storedProvider: args.storedProvider,
			isProviderConfigured: candidate => this.byId.get(candidate)?.isConfigured() ?? false,
		})
		return this.get(id)
	}
}
