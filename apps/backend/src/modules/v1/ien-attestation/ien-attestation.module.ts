import { forwardRef, Module } from "@nestjs/common"

import { IenAttestationService } from "./ien-attestation.service"

@Module({
	imports: [
		forwardRef(
			() =>
				// eslint-disable-next-line @typescript-eslint/no-require-imports
				require("../sessions/sessions.module").SessionsModule
		),
	],
	providers: [IenAttestationService],
	exports: [IenAttestationService],
})
export class IenAttestationModule {}
