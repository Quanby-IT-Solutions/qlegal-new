import { Module } from "@nestjs/common"

import { FilesModule } from "../files/files.module"
import { QsignSigningModule } from "../qsign-signing/qsign-signing.module"
import { BatchNotarizationController } from "./batch-notarization.controller"
import { BatchNotarizationService } from "./batch-notarization.service"
import { BatchSealingWorker } from "./batch-sealing.worker"

@Module({
	imports: [FilesModule, QsignSigningModule],
	controllers: [BatchNotarizationController],
	providers: [BatchNotarizationService, BatchSealingWorker],
	exports: [BatchNotarizationService, BatchSealingWorker],
})
export class BatchNotarizationModule {}
