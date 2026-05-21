import { Module } from "@nestjs/common"

import { RegistryActNotarizedController } from "./registry-act-notarized.controller"
import { RegistryController } from "./registry.controller"
import { RegistryService } from "./registry.service"

@Module({
	controllers: [RegistryController, RegistryActNotarizedController],
	providers: [RegistryService],
	exports: [RegistryService],
})
export class RegistryModule {}
