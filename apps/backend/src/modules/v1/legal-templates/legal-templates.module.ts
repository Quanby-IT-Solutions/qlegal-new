import { Module } from "@nestjs/common"

import { env } from "@/config/env.config"
import { FilesModule } from "@/modules/v1/files/files.module"

import {
	DocumentConversionService,
	type DocumentConversionOptions,
} from "./document-conversion.service"
import { LegalTemplatesController } from "./legal-templates.controller"
import { LegalTemplatesService } from "./legal-templates.service"

const documentConversionOptions: DocumentConversionOptions = {
	libreOfficeBin: env.LIBREOFFICE_BIN,
}

@Module({
	imports: [FilesModule],
	controllers: [LegalTemplatesController],
	providers: [
		LegalTemplatesService,
		{
			provide: DocumentConversionService,
			useFactory: () => new DocumentConversionService(documentConversionOptions),
		},
	],
})
export class LegalTemplatesModule {}
