import { Module } from "@nestjs/common"

import { PkiModule } from "@/modules/v1/pki/pki.module"

import { EnpCustodyService } from "./enp-custody.service"
import { PadesLtvService } from "./pades-ltv.service"
import { createOrgSealSource } from "./seal.provider"
import { signingHostConfigFromEnv } from "./signing-host.config"
import { ORG_SEAL_SOURCE, TRUST_ANCHORS } from "./signing.tokens"
import { createTrustAnchors } from "./trust-anchors.provider"

@Module({
	imports: [PkiModule],
	providers: [
		{
			provide: TRUST_ANCHORS,
			useFactory: () => createTrustAnchors(signingHostConfigFromEnv()),
		},
		{
			provide: ORG_SEAL_SOURCE,
			useFactory: () => createOrgSealSource(signingHostConfigFromEnv()),
		},
		EnpCustodyService,
		PadesLtvService,
	],
	exports: [TRUST_ANCHORS, ORG_SEAL_SOURCE, EnpCustodyService, PadesLtvService],
})
export class SigningModule {}
