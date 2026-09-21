import { Module } from "@nestjs/common"

import { RateLimitModule } from "@/common/rate-limit/rate-limit.module"

import {
	EnterprisePrefilledFormsController,
	PublicEnterprisePrefilledFormsController,
} from "./enterprise-prefilled-forms.controller"
import { EnterprisePrefilledFormsService } from "./enterprise-prefilled-forms.service"

@Module({
	imports: [RateLimitModule],
	controllers: [EnterprisePrefilledFormsController, PublicEnterprisePrefilledFormsController],
	providers: [EnterprisePrefilledFormsService],
})
export class EnterprisePrefilledFormsModule {}
