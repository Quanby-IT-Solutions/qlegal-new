import { Module } from "@nestjs/common"

import { WarehouseTokensController } from "./warehouse-tokens.controller"
import { WarehouseTokensService } from "./warehouse-tokens.service"

@Module({
	controllers: [WarehouseTokensController],
	providers: [WarehouseTokensService],
	exports: [WarehouseTokensService],
})
export class WarehouseTokensModule {}
