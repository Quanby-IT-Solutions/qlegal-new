import { Module } from "@nestjs/common"

import { RegistryModule } from "../registry/registry.module"
import { TokensModule } from "../tokens/tokens.module"
import { NotarialRecordRequestsController } from "./notarial-record-requests.controller"
import { NotarialRecordRequestsService } from "./notarial-record-requests.service"

/** RON-142 — Inspection and Reproduction requests about an existing ENB entry. */
@Module({
	imports: [RegistryModule, TokensModule],
	controllers: [NotarialRecordRequestsController],
	providers: [NotarialRecordRequestsService],
	exports: [NotarialRecordRequestsService],
})
export class NotarialRecordRequestsModule {}
