import { Module } from "@nestjs/common"

import { FilesModule } from "@/modules/v1/files/files.module"

import { DocumentConversionService } from "./document-conversion.service"
import { LegalTemplatesController } from "./legal-templates.controller"
import { LegalTemplatesService } from "./legal-templates.service"
import { PersonalTemplatesService } from "./personal-templates.service"

@Module({
	imports: [FilesModule],
	controllers: [LegalTemplatesController],
	providers: [LegalTemplatesService, DocumentConversionService, PersonalTemplatesService],
	exports: [LegalTemplatesService],
})
export class LegalTemplatesModule {}
