import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { FilesModule } from "../files/files.module"
import { RegistryModule } from "../registry/registry.module"
import { TokensModule } from "../tokens/tokens.module"
import { NotarialRequestCopyController } from "./notarial-request-copy.controller"
import { NotarialRequestsController } from "./notarial-requests.controller"
import { NotarialRequestsService } from "./notarial-requests.service"

/** Notarial Request (CTC first) — separate from RON-142 notarial record requests. */
@Module({
	imports: [RegistryModule, FilesModule, TokensModule],
	controllers: [NotarialRequestsController, NotarialRequestCopyController],
	providers: [NotarialRequestsService, emailAdapterProvider],
	exports: [NotarialRequestsService],
})
export class NotarialRequestsModule {}
