import { forwardRef, Module } from "@nestjs/common"
import { eq } from "drizzle-orm"

import { appointments } from "@repo/db/schema"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { NotarizedPdfDeliveryModule } from "@/services/email/notarized-pdf-delivery.module"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { db } from "@/common/database/database.client"
import { SigningModule } from "@/common/signing/signing.module"

import { EmailMfaModule } from "../email-mfa/email-mfa.module"
import { EmailMfaService } from "../email-mfa/email-mfa.service"
import { FilesModule } from "../files/files.module"
import { IenAttestationService } from "../ien-attestation/ien-attestation.service"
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
	QSIGN_ATTESTATION,
	QSIGN_ENB_SYNC,
	QSIGN_ENP_HANDOFF,
	QSIGN_NEXT_TURN,
	QSIGN_SIGNER_ACCESS_REVOKED,
	QSIGN_SIGNING_UPDATED,
	QSIGN_STEP_UP,
	type QsignAttestationGate,
} from "./qsign-signing.ports"
import { QsignSigningService } from "./qsign-signing.service"
import { SignerEmailCorrectionNoticesService } from "./signer-email-correction-notices.service"

@Module({
	imports: [
		FilesModule,
		SigningModule,
		EmailMfaModule,
		QuicksignModule,
		NotarizedPdfDeliveryModule,
		forwardRef(() => require("../sessions/sessions.module").SessionsModule),
		forwardRef(() => require("../ien-attestation/ien-attestation.module").IenAttestationModule),
	],
	controllers: [QsignSigningController],
	providers: [
		QsignSigningService,
		QsignSavedSignatureService,
		SignerEmailCorrectionNoticesService,
		emailAdapterProvider,
		QsignNotarizedPackageBuilder,
		HypervergeKycLogsService,
		QsignNotarizeSealService,
		{ provide: QSIGN_STEP_UP, useExisting: EmailMfaService },
		{ provide: QSIGN_NEXT_TURN, useExisting: QuicksignService },
		{ provide: QSIGN_ENP_HANDOFF, useExisting: QsignNotarizeSealService },
		{ provide: QSIGN_ENB_SYNC, useExisting: MeetingEnbSigningService },
		{ provide: QSIGN_SIGNING_UPDATED, useExisting: MeetingSignersService },
		{ provide: QSIGN_SIGNER_ACCESS_REVOKED, useExisting: MeetingSignersService },
		{
			provide: QSIGN_ATTESTATION,
			useFactory: (attestation: IenAttestationService): QsignAttestationGate => ({
				async assertBeforeMeetingSign({ appointmentId, documentFileObjectId, signerUserId }) {
					const [apt] = await db
						.select()
						.from(appointments)
						.where(eq(appointments.id, appointmentId))
						.limit(1)
					if (!apt) return
					await attestation.assertUserAttestationBeforeMeetingSign({
						apt,
						documentFileId: documentFileObjectId,
						signerUserId,
					})
				},
				async ensureRecordedForMeetingSign({
					appointmentId,
					documentFileObjectId,
					signerUserId,
				}) {
					await attestation.ensureUserAttestationForMeetingSign({
						appointmentId,
						documentFileId: documentFileObjectId,
						signerUserId,
					})
				},
				async assertBeforeQuicksignSign({ quicksignProjectId, signerUserId }) {
					await attestation.assertEnpAttestationBeforeQuicksignSign({
						quicksignProjectId,
						signerUserId,
					})
				},
			}),
			inject: [IenAttestationService],
		},
	],
	exports: [QsignSigningService, QsignSavedSignatureService],
})
export class QsignSigningModule {}
