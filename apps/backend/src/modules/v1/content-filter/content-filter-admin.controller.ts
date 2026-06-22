import { Controller, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { ContentFilterAdminService } from "./content-filter-admin.service"

@Controller()
@UseGuards(QlegalSessionGuard, RoleGuard)
@Roles("admin", "super_admin")
export class ContentFilterAdminController {
	constructor(private readonly service: ContentFilterAdminService) {}

	@Implement(v1.contentFilter.list)
	async list() {
		return implement(v1.contentFilter.list).handler(async ({ input }) => this.service.list(input))
	}

	@Implement(v1.contentFilter.create)
	async create() {
		return implement(v1.contentFilter.create).handler(async ({ input }) =>
			this.service.create(input)
		)
	}

	@Implement(v1.contentFilter.update)
	async update() {
		return implement(v1.contentFilter.update).handler(async ({ input }) =>
			this.service.update(input)
		)
	}

	@Implement(v1.contentFilter.setActive)
	async setActive() {
		return implement(v1.contentFilter.setActive).handler(async ({ input }) =>
			this.service.setActive(input)
		)
	}

	@Implement(v1.contentFilter.delete)
	async delete() {
		return implement(v1.contentFilter.delete).handler(async ({ input }) =>
			this.service.delete(input.id)
		)
	}
}
