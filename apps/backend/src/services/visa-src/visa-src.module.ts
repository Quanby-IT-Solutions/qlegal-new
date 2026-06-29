import { Module } from "@nestjs/common"

import { VisaSrcService } from "./visa-src.service"

@Module({
	providers: [VisaSrcService],
	exports: [VisaSrcService],
})
export class VisaSrcModule {}
