import { Module } from "@nestjs/common"

import { ContentFilterModule } from "@/common/content-filter/content-filter.module"

import { ContentFilterAdminController } from "./content-filter-admin.controller"
import { ContentFilterAdminService } from "./content-filter-admin.service"

@Module({
	imports: [ContentFilterModule],
	controllers: [ContentFilterAdminController],
	providers: [ContentFilterAdminService],
})
export class ContentFilterAdminModule {}
