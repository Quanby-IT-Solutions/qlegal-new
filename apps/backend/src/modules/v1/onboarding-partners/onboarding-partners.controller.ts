import { Controller, NotFoundException, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { OnboardingPartnersService } from "./onboarding-partners.service"

@Controller()
export class OnboardingPartnersController {
	constructor(private readonly service: OnboardingPartnersService) {}

	@AllowAnonymous()
	@Implement(v1.onboardingPartners.listActive)
	async listActive() {
		return implement(v1.onboardingPartners.listActive).handler(async () => {
			return this.service.listActive()
		})
	}

	@AllowAnonymous()
	@Implement(v1.onboardingPartners.resolve)
	async resolve() {
		return implement(v1.onboardingPartners.resolve).handler(async ({ input }) => {
			try {
				return await this.service.resolve(input.token)
			} catch (e) {
				if (e instanceof NotFoundException) {
					throw new ORPCError("NOT_FOUND", { message: e.message })
				}
				return runOrpcHandler(async () => {
					throw e
				})
			}
		})
	}

	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	@Implement(v1.onboardingPartners.adminList)
	async adminList() {
		return implement(v1.onboardingPartners.adminList).handler(async () => {
			return runOrpcHandler(() => this.service.adminList())
		})
	}

	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	@Implement(v1.onboardingPartners.adminVolume)
	async adminVolume() {
		return implement(v1.onboardingPartners.adminVolume).handler(async () => {
			return runOrpcHandler(() => this.service.adminVolume())
		})
	}

	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	@Implement(v1.onboardingPartners.adminCreate)
	async adminCreate() {
		return implement(v1.onboardingPartners.adminCreate).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.adminCreate(input))
		})
	}

	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	@Implement(v1.onboardingPartners.adminUpdate)
	async adminUpdate() {
		return implement(v1.onboardingPartners.adminUpdate).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.adminUpdate(input))
		})
	}

	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	@Implement(v1.onboardingPartners.adminRotateToken)
	async adminRotateToken() {
		return implement(v1.onboardingPartners.adminRotateToken).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.adminRotateToken(input.id))
		})
	}
}
