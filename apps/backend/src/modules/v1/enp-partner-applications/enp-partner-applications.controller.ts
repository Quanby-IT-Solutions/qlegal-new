import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"

import { EnpPartnerApplicationsService } from "./enp-partner-applications.service"

@Controller()
export class EnpPartnerApplicationsController {
	constructor(private readonly enpPartnerApplicationsService: EnpPartnerApplicationsService) {}

	@Implement(v1.enpPartnerApplication.submit)
	@AllowAnonymous()
	async submitEnpPartnerApplication() {
		return implement(v1.enpPartnerApplication.submit).handler(async ({ input }) => {
			return this.enpPartnerApplicationsService.submit({ payload: input })
		})
	}
}
