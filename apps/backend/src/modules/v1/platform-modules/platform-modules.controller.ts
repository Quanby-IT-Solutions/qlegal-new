import { Controller, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { PlatformModulesService } from "./platform-modules.service"

@Controller()
export class PlatformModulesController {
	constructor(private readonly service: PlatformModulesService) {}

	@Implement(v1.platformModules.getCommissionApplications)
	@AllowAnonymous()
	async getCommissionApplications() {
		return implement(v1.platformModules.getCommissionApplications).handler(async () => {
			return this.service.getCommissionApplications()
		})
	}

	@Implement(v1.platformModules.setCommissionApplications)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async setCommissionApplications(@Session() session: UserSession) {
		return implement(v1.platformModules.setCommissionApplications).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setCommissionApplications(input, actorId)
		})
	}

	@Implement(v1.platformModules.getNotarize)
	@AllowAnonymous()
	async getNotarize() {
		return implement(v1.platformModules.getNotarize).handler(async () => {
			return this.service.getNotarize()
		})
	}

	@Implement(v1.platformModules.setNotarize)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async setNotarize(@Session() session: UserSession) {
		return implement(v1.platformModules.setNotarize).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setNotarize(input, actorId)
		})
	}

	@Implement(v1.platformModules.getAppointments)
	@AllowAnonymous()
	async getAppointments() {
		return implement(v1.platformModules.getAppointments).handler(async () => {
			return this.service.getAppointments()
		})
	}

	@Implement(v1.platformModules.setAppointments)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async setAppointments(@Session() session: UserSession) {
		return implement(v1.platformModules.setAppointments).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setAppointments(input, actorId)
		})
	}

	@Implement(v1.platformModules.getTokenPurchase)
	@AllowAnonymous()
	async getTokenPurchase() {
		return implement(v1.platformModules.getTokenPurchase).handler(async () => {
			return this.service.getTokenPurchase()
		})
	}

	@Implement(v1.platformModules.setTokenPurchase)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async setTokenPurchase(@Session() session: UserSession) {
		return implement(v1.platformModules.setTokenPurchase).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setTokenPurchase(input, actorId)
		})
	}

	@Implement(v1.platformModules.getPayments)
	@AllowAnonymous()
	async getPayments() {
		return implement(v1.platformModules.getPayments).handler(async () => {
			return this.service.getPayments()
		})
	}

	@Implement(v1.platformModules.setPayments)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async setPayments(@Session() session: UserSession) {
		return implement(v1.platformModules.setPayments).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setPayments(input, actorId)
		})
	}

	@Implement(v1.platformModules.getAltPayNet)
	@AllowAnonymous()
	async getAltPayNet() {
		return implement(v1.platformModules.getAltPayNet).handler(async () => {
			return this.service.getAltPayNet()
		})
	}

	@Implement(v1.platformModules.setAltPayNet)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async setAltPayNet(@Session() session: UserSession) {
		return implement(v1.platformModules.setAltPayNet).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setAltPayNet(input, actorId)
		})
	}

	@Implement(v1.platformModules.getEnpApproveLimit)
	@AllowAnonymous()
	async getEnpApproveLimit() {
		return implement(v1.platformModules.getEnpApproveLimit).handler(async () => {
			return this.service.getEnpApproveLimit()
		})
	}

	@Implement(v1.platformModules.setEnpApproveLimit)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async setEnpApproveLimit(@Session() session: UserSession) {
		return implement(v1.platformModules.setEnpApproveLimit).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setEnpApproveLimit(input, actorId)
		})
	}

	@Implement(v1.platformModules.getQueuedSignerAdmission)
	@AllowAnonymous()
	async getQueuedSignerAdmission() {
		return implement(v1.platformModules.getQueuedSignerAdmission).handler(async () => {
			return this.service.getQueuedSignerAdmission()
		})
	}

	@Implement(v1.platformModules.setQueuedSignerAdmission)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async setQueuedSignerAdmission(@Session() session: UserSession) {
		return implement(v1.platformModules.setQueuedSignerAdmission).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setQueuedSignerAdmission(input, actorId)
		})
	}

	@Implement(v1.platformModules.getPostpaidBilling)
	@AllowAnonymous()
	async getPostpaidBilling() {
		return implement(v1.platformModules.getPostpaidBilling).handler(async () => {
			return this.service.getPostpaidBilling()
		})
	}

	@Implement(v1.platformModules.setPostpaidBilling)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async setPostpaidBilling(@Session() session: UserSession) {
		return implement(v1.platformModules.setPostpaidBilling).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setPostpaidBilling(input, actorId)
		})
	}

	@Implement(v1.platformModules.getPostpaidStatementPayment)
	@AllowAnonymous()
	async getPostpaidStatementPayment() {
		return implement(v1.platformModules.getPostpaidStatementPayment).handler(async () => {
			return this.service.getPostpaidStatementPayment()
		})
	}

	@Implement(v1.platformModules.setPostpaidStatementPayment)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async setPostpaidStatementPayment(@Session() session: UserSession) {
		return implement(v1.platformModules.setPostpaidStatementPayment).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setPostpaidStatementPayment(input, actorId)
		})
	}

	@Implement(v1.platformModules.getDailyLiveness)
	@AllowAnonymous()
	async getDailyLiveness() {
		return implement(v1.platformModules.getDailyLiveness).handler(async () => {
			return this.service.getDailyLiveness()
		})
	}

	@Implement(v1.platformModules.setDailyLiveness)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async setDailyLiveness(@Session() session: UserSession) {
		return implement(v1.platformModules.setDailyLiveness).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setDailyLiveness(input, actorId)
		})
	}

	@Implement(v1.platformModules.getEmailMfaDefault)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async getEmailMfaDefault() {
		return implement(v1.platformModules.getEmailMfaDefault).handler(async () => {
			return this.service.getEmailMfaDefault()
		})
	}

	@Implement(v1.platformModules.setEmailMfaDefault)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async setEmailMfaDefault(@Session() session: UserSession) {
		return implement(v1.platformModules.setEmailMfaDefault).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setEmailMfaDefault(input, actorId)
		})
	}
}
