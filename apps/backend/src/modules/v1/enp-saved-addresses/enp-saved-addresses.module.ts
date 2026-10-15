import { Module } from "@nestjs/common"

import { EnpSavedAddressesController } from "./enp-saved-addresses.controller"
import { EnpSavedAddressesService } from "./enp-saved-addresses.service"

@Module({
	controllers: [EnpSavedAddressesController],
	providers: [EnpSavedAddressesService],
	exports: [EnpSavedAddressesService],
})
export class EnpSavedAddressesModule {}
