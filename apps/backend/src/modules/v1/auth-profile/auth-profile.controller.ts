import { Controller, Logger, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { clearAuthSessionCookies } from "@/common/session/auth-cookie-cleanup"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, applyDelay, getMockScenario } from "../mock-data/mock-scenario.util"
import { AuthProfileService } from "./auth-profile.service"

@Controller()
export class AuthProfileController {
	private readonly log = new Logger(AuthProfileController.name)

	constructor(private readonly service: AuthProfileService) {}

	private rejectPlatformMismatchIfPresent(context: unknown, req?: Request): void {
		const response = (context as { response?: Response }).response
		const request = (context as { request?: Request }).request ?? req
		if (!request?.qlegalSessionPlatformMismatch) return
		clearAuthSessionCookies(response)
		throw new ORPCError("UNAUTHORIZED", {
			message: "Session belongs to another platform. Please sign in again.",
		})
	}

	private readQlegalSession(context: unknown, req?: Request): QlegalSessionContext | null {
		const fromContext =
			context && typeof context === "object" && "qlegal" in context
				? ((context as { qlegal?: QlegalSessionContext | null }).qlegal ?? null)
				: null
		return fromContext ?? req?.qlegalSessionContext ?? null
	}

	private resolveProfileReadSession(
		context: unknown,
		userId: string,
		req?: Request
	): QlegalSessionContext | null {
		const qlegal = this.readQlegalSession(context, req)
		if (!qlegal) {
			this.rejectPlatformMismatchIfPresent(context, req)
			return null
		}
		if (qlegal.userId !== userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Session context does not match authenticated user",
			})
		}
		return qlegal
	}

	private requirePlatformSession(
		context: unknown,
		userId: string,
		req?: Request
	): QlegalSessionContext {
		const qlegal = this.readQlegalSession(context, req)
		if (!qlegal) {
			this.rejectPlatformMismatchIfPresent(context, req)
			throw new ORPCError("UNAUTHORIZED", {
				message: "Authentication required for this platform",
			})
		}
		if (qlegal.userId !== userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Session context does not match authenticated user",
			})
		}
		return qlegal
	}

	@AllowAnonymous()
	@Implement(v1.authProfile.listEnpOnboardingSubOrgs)
	async listEnpOnboardingSubOrgs() {
		return implement(v1.authProfile.listEnpOnboardingSubOrgs).handler(async () => {
			return runOrpcHandler(() => this.service.listEnpOnboardingSubOrgs())
		})
	}

	@Implement(v1.authProfile.me)
	async getMe(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.authProfile.me).handler(async ({ context }) => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Profile")
			await applyDelay(scenario)
			const qlegal = this.resolveProfileReadSession(context, userId, req)
			return runOrpcHandler(() =>
				this.service.getProfile(userId, qlegal?.role ?? "none", qlegal?.activeContext ?? null)
			)
		})
	}

	@Implement(v1.authProfile.bootstrap)
	async getBootstrap(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.authProfile.bootstrap).handler(async ({ context }) => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Profile")
			await applyDelay(scenario)
			const qlegal = this.resolveProfileReadSession(context, userId, req)
			return runOrpcHandler(() => this.service.getBootstrap(userId, qlegal?.activeContext ?? null))
		})
	}

	@Implement(v1.authProfile.ensureClientProfile)
	async ensureClientProfile(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.authProfile.ensureClientProfile).handler(
			async ({ context }: { context: unknown }) => {
				const userId = session.user?.id
				if (!userId) {
					throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
				}
				const scenario = getMockScenario(req)
				applyCommonScenario(scenario, "Profile")
				await applyDelay(scenario)
				const qlegal = this.requirePlatformSession(context, userId, req)
				await this.service.ensureClientProfile(userId, qlegal?.platformId)
				return { ok: true as const }
			}
		)
	}

	@Implement(v1.authProfile.bootstrapRole)
	async bootstrapRole(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.authProfile.bootstrapRole).handler(async ({ input, context }) => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Profile")
			await applyDelay(scenario)
			const qlegal = this.requirePlatformSession(context, userId, req)
			try {
				this.log.debug(
					`bootstrapRole start userId=${userId} platformId=${qlegal?.platformId ?? "(none)"} role=${String((input as { role?: unknown }).role)}`
				)
				const result = await runOrpcHandler(() =>
					this.service.bootstrapRole(
						userId,
						input as Parameters<AuthProfileService["bootstrapRole"]>[1],
						qlegal?.platformId
					)
				)
				this.log.debug(`bootstrapRole success userId=${userId}`)
				return result
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error)
				const stack = error instanceof Error ? error.stack : undefined
				this.log.error(`bootstrapRole failed userId=${userId}: ${message}`, stack)
				throw error
			}
		})
	}

	@Implement(v1.authProfile.cancelEnpOnboarding)
	async cancelEnpOnboarding(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.authProfile.cancelEnpOnboarding).handler(async () => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Profile")
			await applyDelay(scenario)
			return runOrpcHandler(() => this.service.cancelEnpOnboarding(userId))
		})
	}

	@Implement(v1.authProfile.update)
	async updateProfile(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.authProfile.update).handler(async ({ input, context }) => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Profile")
			this.requirePlatformSession(context, userId, req)
			return runOrpcHandler(() => this.service.updateProfile(userId, input))
		})
	}

	@Implement(v1.authProfile.identityHistory)
	async identityHistory(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.authProfile.identityHistory).handler(async ({ context }) => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Identity History")
			this.requirePlatformSession(context, userId, req)
			return runOrpcHandler(() => this.service.getIdentityHistory(userId))
		})
	}

	@Implement(v1.authProfile.identityLatestWorkflowFlags)
	async identityLatestWorkflowFlags(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.authProfile.identityLatestWorkflowFlags).handler(async ({ context }) => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			const scenario = getMockScenario(req)
			if (scenario === "empty") return { workflowFlags: [] }
			applyCommonScenario(scenario, "Identity Workflow Flags")
			this.requirePlatformSession(context, userId, req)
			return runOrpcHandler(() => this.service.getIdentityLatestWorkflowFlags(userId))
		})
	}

	@Implement(v1.authProfile.dismissIdentityExpiryNotice)
	async dismissIdentityExpiryNotice(@Session() session: UserSession) {
		return implement(v1.authProfile.dismissIdentityExpiryNotice).handler(async () => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			return runOrpcHandler(() => this.service.dismissIdentityExpiryNotice(userId))
		})
	}

	@Implement(v1.authProfile.dismissCommissionExpiryWarning)
	async dismissCommissionExpiryWarning(@Session() session: UserSession) {
		return implement(v1.authProfile.dismissCommissionExpiryWarning).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			return runOrpcHandler(() => this.service.dismissCommissionExpiryWarning(userId, input))
		})
	}

	@Implement(v1.authProfile.snoozeCommissionExpiryWarning)
	async snoozeCommissionExpiryWarning(@Session() session: UserSession) {
		return implement(v1.authProfile.snoozeCommissionExpiryWarning).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			return runOrpcHandler(() => this.service.snoozeCommissionExpiryWarning(userId, input))
		})
	}

	@Implement(v1.authProfile.dismissGovernmentIdExpiryWarning)
	async dismissGovernmentIdExpiryWarning(@Session() session: UserSession) {
		return implement(v1.authProfile.dismissGovernmentIdExpiryWarning).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			return runOrpcHandler(() => this.service.dismissGovernmentIdExpiryWarning(userId, input))
		})
	}

	@Implement(v1.authProfile.snoozeGovernmentIdExpiryWarning)
	async snoozeGovernmentIdExpiryWarning(@Session() session: UserSession) {
		return implement(v1.authProfile.snoozeGovernmentIdExpiryWarning).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			return runOrpcHandler(() => this.service.snoozeGovernmentIdExpiryWarning(userId, input))
		})
	}

	@Implement(v1.authProfile.acceptTerms)
	async acceptTerms(@Session() session: UserSession) {
		return implement(v1.authProfile.acceptTerms).handler(async () => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			return runOrpcHandler(() => this.service.acceptTerms(userId))
		})
	}

	@Implement(v1.authProfile.switchWorkspace)
	async switchWorkspace(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.authProfile.switchWorkspace).handler(async ({ input, context }) => {
			const userId = session.user?.id
			if (!userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			const qlegal = this.readQlegalSession(context, req)
			const sessionId = qlegal?.sessionId ?? session.session?.id
			if (!sessionId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			if (qlegal && qlegal.userId !== userId) {
				throw new ORPCError("FORBIDDEN", {
					message: "Session context does not match authenticated user",
				})
			}
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Profile")
			await applyDelay(scenario)
			return runOrpcHandler(() => this.service.switchWorkspace(userId, sessionId, input))
		})
	}
}
