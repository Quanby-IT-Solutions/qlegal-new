import { Module } from "@nestjs/common"

import { FilesModule } from "@/modules/v1/files/files.module"

import { LegalTemplatesController } from "./legal-templates.controller"
import { LegalTemplatesService } from "./legal-templates.service"

@Module({
	imports: [FilesModule],
	controllers: [LegalTemplatesController],
	providers: [LegalTemplatesService],
})
export class LegalTemplatesModule {}
