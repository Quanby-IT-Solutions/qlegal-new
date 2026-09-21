import { Global, Logger, Module, type OnModuleInit } from "@nestjs/common"

import { env } from "@/config/env.config"

import { DoconchainSigningAdapter } from "./adapters/doconchain-signing.adapter"
import { DocusignSigningAdapter } from "./adapters/docusign-signing.adapter"
import { DocumentSigningRegistry } from "./document-signing.registry"
import { type SigningCapability, type SigningProviderId } from "./document-signing.types"

/**
 * Registry of every vendor implementation, keyed by id (DS-PRV-1).
 *
 * Adding a vendor means adding a class and one entry here — not a branch in six
 * services (F-16). Adobe Sign joins at DS-PRV-4; its adapter lives on
 * `origin/notario-adobe` and is not in this tree yet.
 *
 * This module changes no behaviour on its own: nothing injects the registry until
 * DS-PRV-2 migrates the call sites.
 */
@Global()
@Module({
	providers: [
		DoconchainSigningAdapter,
		DocusignSigningAdapter,
		{
			provide: DocumentSigningRegistry,
			useFactory: (doconchain: DoconchainSigningAdapter, docusign: DocusignSigningAdapter) =>
				new DocumentSigningRegistry([doconchain, docusign]),
			inject: [DoconchainSigningAdapter, DocusignSigningAdapter],
		},
	],
	exports: [DocumentSigningRegistry, DoconchainSigningAdapter, DocusignSigningAdapter],
})
export class DocumentSigningModule implements OnModuleInit {
	private readonly log = new Logger(DocumentSigningModule.name)

	constructor(private readonly registry: DocumentSigningRegistry) {}

	/**
	 * Surface a provider/flow incompatibility at startup rather than when an ENP
	 * reaches for it mid-session. The ENB notarial book needs a signature image
	 * from every party, so a configured provider that cannot supply one is a
	 * configuration error, not a runtime surprise.
	 */
	onModuleInit(): void {
		const configured = env.DOCUMENT_SIGNING_PROVIDER as SigningProviderId
		if (configured === "doconchain") return

		const provider = this.registry.get(configured)
		const required: SigningCapability[] = ["signatureImage"]
		const missing = required.filter(capability => !provider.capabilities[capability])
		if (missing.length) {
			throw new Error(
				`DOCUMENT_SIGNING_PROVIDER=${configured} cannot supply ${missing.join(", ")}, ` +
					`which the ENB notarial book requires. Select a different provider.`
			)
		}
		this.log.log(`Document signing provider: ${configured}`)
	}
}
