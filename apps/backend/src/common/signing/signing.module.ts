import { Module } from "@nestjs/common"

import { EnpCustodyService } from "./enp-custody.service"
import { createOrgSealSource } from "./seal.provider"
import { signingHostConfigFromEnv } from "./signing-host.config"
import { ORG_SEAL_SOURCE, TRUST_ANCHORS } from "./signing.tokens"
import { createTrustAnchors } from "./trust-anchors.provider"

@Module({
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
	],
	exports: [TRUST_ANCHORS, ORG_SEAL_SOURCE, EnpCustodyService],
})
export class SigningModule {}
