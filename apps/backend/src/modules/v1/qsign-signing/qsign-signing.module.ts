import { Module } from "@nestjs/common"

import { SigningModule } from "@/common/signing/signing.module"

import { EmailMfaModule } from "../email-mfa/email-mfa.module"
import { EmailMfaService } from "../email-mfa/email-mfa.service"
import { FilesModule } from "../files/files.module"
import { QuicksignModule } from "../quicksign/quicksign.module"
import { QuicksignService } from "../quicksign/quicksign.service"
import { QsignSigningController } from "./qsign-signing.controller"
import { UnavailableEnpNotarizationHandoff } from "./qsign-signing.enp"
import { QSIGN_ENP_HANDOFF, QSIGN_NEXT_TURN, QSIGN_STEP_UP } from "./qsign-signing.ports"
import { QsignSigningService } from "./qsign-signing.service"

@Module({
	imports: [FilesModule, SigningModule, EmailMfaModule, QuicksignModule],
	controllers: [QsignSigningController],
	providers: [
		QsignSigningService,
		UnavailableEnpNotarizationHandoff,
		{ provide: QSIGN_STEP_UP, useExisting: EmailMfaService },
		{ provide: QSIGN_NEXT_TURN, useExisting: QuicksignService },
		{ provide: QSIGN_ENP_HANDOFF, useExisting: UnavailableEnpNotarizationHandoff },
	],
	exports: [QsignSigningService],
})
export class QsignSigningModule {}
