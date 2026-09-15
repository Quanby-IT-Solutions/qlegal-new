import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"

import { SalesLeadsService } from "./sales-leads.service"

@Controller()
export class SalesLeadsController {
	constructor(private readonly salesLeadsService: SalesLeadsService) {}

	@Implement(v1.salesLead.submit)
	@AllowAnonymous()
	async submitSalesLead() {
		return implement(v1.salesLead.submit).handler(async ({ input }) => {
			return this.salesLeadsService.submit({ payload: input })
		})
	}
}
