import { Module } from "@nestjs/common"

import { AuthAppleController } from "./auth-apple.controller"
import { AuthAppleService } from "./auth-apple.service"

@Module({
	controllers: [AuthAppleController],
	providers: [AuthAppleService],
})
export class AuthAppleModule {}
