import { Module } from "@nestjs/common"

import { RegistryModule } from "@/modules/v1/registry/registry.module"

import { SignedController } from "./signed.controller"
import { SignedService } from "./signed.service"

@Module({
	imports: [RegistryModule],
	controllers: [SignedController],
	providers: [SignedService],
})
export class SignedModule {}
