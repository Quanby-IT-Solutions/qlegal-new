import { forwardRef, Module } from "@nestjs/common"

import { NotarizedPdfDeliveryModule } from "@/services/email/notarized-pdf-delivery.module"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { SigningModule } from "@/common/signing/signing.module"

import { EmailMfaModule } from "../email-mfa/email-mfa.module"
import { EmailMfaService } from "../email-mfa/email-mfa.service"
import { FilesModule } from "../files/files.module"
import { QuicksignModule } from "../quicksign/quicksign.module"
import { QuicksignService } from "../quicksign/quicksign.service"
import { MeetingEnbSigningService } from "../sessions/meeting-enb-signing.service"
import { MeetingSignersService } from "../sessions/meeting-signers.service"
import {
	QsignNotarizedPackageBuilder,
	QsignNotarizeSealService,
} from "./qsign-notarize-seal.service"
import { QsignSavedSignatureService } from "./qsign-saved-signature.service"
import { QsignSigningController } from "./qsign-signing.controller"
import {
	QSIGN_ENB_SYNC,
	QSIGN_ENP_HANDOFF,
	QSIGN_NEXT_TURN,
	QSIGN_SIGNING_UPDATED,
	QSIGN_STEP_UP,
} from "./qsign-signing.ports"
import { QsignSigningService } from "./qsign-signing.service"

@Module({
	imports: [
		FilesModule,
		SigningModule,
		EmailMfaModule,
		QuicksignModule,
		NotarizedPdfDeliveryModule,
		forwardRef(() => require("../sessions/sessions.module").SessionsModule),
	],
	controllers: [QsignSigningController],
	providers: [
		QsignSigningService,
		QsignSavedSignatureService,
		QsignNotarizedPackageBuilder,
		HypervergeKycLogsService,
		QsignNotarizeSealService,
		{ provide: QSIGN_STEP_UP, useExisting: EmailMfaService },
		{ provide: QSIGN_NEXT_TURN, useExisting: QuicksignService },
		{ provide: QSIGN_ENP_HANDOFF, useExisting: QsignNotarizeSealService },
		{ provide: QSIGN_ENB_SYNC, useExisting: MeetingEnbSigningService },
		{ provide: QSIGN_SIGNING_UPDATED, useExisting: MeetingSignersService },
	],
	exports: [QsignSigningService],
})
export class QsignSigningModule {}
