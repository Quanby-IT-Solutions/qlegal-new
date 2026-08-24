import { forwardRef, Module } from "@nestjs/common"

import { IenAttestationController } from "./ien-attestation.controller"
import { IenAttestationService } from "./ien-attestation.service"

@Module({
	imports: [forwardRef(() => require("../sessions/sessions.module").SessionsModule)],
	controllers: [IenAttestationController],
	providers: [IenAttestationService],
	exports: [IenAttestationService],
})
export class IenAttestationModule {}
