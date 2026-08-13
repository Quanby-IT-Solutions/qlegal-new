import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"

import { PartnerOrdersService } from "./partner-orders.service"

@Controller()
export class PartnerOrdersController {
	constructor(private readonly partnerOrdersService: PartnerOrdersService) {}

	@Implement(v1.partnerOrder.submit)
	@AllowAnonymous()
	async submitPartnerOrder() {
		return implement(v1.partnerOrder.submit).handler(async ({ input }) => {
			return this.partnerOrdersService.submit({ payload: input })
		})
	}
}
