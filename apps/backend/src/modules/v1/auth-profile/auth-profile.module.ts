import { Module } from "@nestjs/common"

import { AuthProfileController } from "./auth-profile.controller"
import { AuthProfileService } from "./auth-profile.service"

@Module({
	controllers: [AuthProfileController],
	providers: [AuthProfileService],
})
export class AuthProfileModule {}
