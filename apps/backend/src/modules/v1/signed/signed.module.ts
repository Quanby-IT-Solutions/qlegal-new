import { Module } from "@nestjs/common"

import { SignedController } from "./signed.controller"
import { SignedService } from "./signed.service"

@Module({
	controllers: [SignedController],
	providers: [SignedService],
})
export class SignedModule {}
