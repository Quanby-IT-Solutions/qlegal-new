import { Injectable, Logger } from "@nestjs/common"
import { and, eq, isNotNull, isNull } from "drizzle-orm"

import { invalidateEmailMfaPreferenceCache } from "@repo/auth/mfa-requirement"
import { platformModuleFlags, sessions, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Inputs, V1Outputs } from "@/config/contract-types"

import { PLATFORM_MODULE_FLAGS_ROW_ID } from "./lib/commission-applications-module"

type StatusDto = V1Outputs["platformModules"]["getCommissionApplications"]
type SetInput = V1Inputs["platformModules"]["setCommissionApplications"]

@Injectable()
export class PlatformModulesService {
	private readonly log = new Logger(PlatformModulesService.name)

	async getCommissionApplications(): Promise<StatusDto> {
		const [row] = await db
			.select()
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return { enabled: row?.commissionApplicationsEnabled ?? false }
	}

	async setCommissionApplications(input: SetInput, actorUserId: string): Promise<StatusDto> {
		const now = new Date()
		const [row] = await db
			.insert(platformModuleFlags)
			.values({
				id: PLATFORM_MODULE_FLAGS_ROW_ID,
				commissionApplicationsEnabled: input.enabled,
				updatedByUserId: actorUserId,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: platformModuleFlags.id,
				set: {
					commissionApplicationsEnabled: input.enabled,
					updatedByUserId: actorUserId,
					updatedAt: now,
				},
			})
			.returning()
		return { enabled: row?.commissionApplicationsEnabled ?? input.enabled }
	}

	async getNotarize(): Promise<StatusDto> {
		const [row] = await db
			.select()
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return { enabled: row?.notarizeEnabled ?? false }
	}

	async setNotarize(input: SetInput, actorUserId: string): Promise<StatusDto> {
		const now = new Date()
		const [row] = await db
			.insert(platformModuleFlags)
			.values({
				id: PLATFORM_MODULE_FLAGS_ROW_ID,
				notarizeEnabled: input.enabled,
				updatedByUserId: actorUserId,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: platformModuleFlags.id,
				set: {
					notarizeEnabled: input.enabled,
					updatedByUserId: actorUserId,
					updatedAt: now,
				},
			})
			.returning()
		return { enabled: row?.notarizeEnabled ?? input.enabled }
	}

	async getAppointments(): Promise<StatusDto> {
		const [row] = await db
			.select()
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return { enabled: row?.appointmentsEnabled ?? false }
	}

	async setAppointments(input: SetInput, actorUserId: string): Promise<StatusDto> {
		const now = new Date()
		const [row] = await db
			.insert(platformModuleFlags)
			.values({
				id: PLATFORM_MODULE_FLAGS_ROW_ID,
				appointmentsEnabled: input.enabled,
				updatedByUserId: actorUserId,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: platformModuleFlags.id,
				set: {
					appointmentsEnabled: input.enabled,
					updatedByUserId: actorUserId,
					updatedAt: now,
				},
			})
			.returning()
		return { enabled: row?.appointmentsEnabled ?? input.enabled }
	}

	async getTokenPurchase(): Promise<StatusDto> {
		const [row] = await db
			.select()
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return { enabled: row?.tokenPurchaseEnabled ?? false }
	}

	async setTokenPurchase(input: SetInput, actorUserId: string): Promise<StatusDto> {
		const now = new Date()
		const [row] = await db
			.insert(platformModuleFlags)
			.values({
				id: PLATFORM_MODULE_FLAGS_ROW_ID,
				tokenPurchaseEnabled: input.enabled,
				updatedByUserId: actorUserId,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: platformModuleFlags.id,
				set: {
					tokenPurchaseEnabled: input.enabled,
					updatedByUserId: actorUserId,
					updatedAt: now,
				},
			})
			.returning()
		return { enabled: row?.tokenPurchaseEnabled ?? input.enabled }
	}

	async getPayments(): Promise<StatusDto> {
		const [row] = await db
			.select()
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return { enabled: row?.paymentsEnabled ?? false }
	}

	async setPayments(input: SetInput, actorUserId: string): Promise<StatusDto> {
		const now = new Date()
		const [row] = await db
			.insert(platformModuleFlags)
			.values({
				id: PLATFORM_MODULE_FLAGS_ROW_ID,
				paymentsEnabled: input.enabled,
				updatedByUserId: actorUserId,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: platformModuleFlags.id,
				set: {
					paymentsEnabled: input.enabled,
					updatedByUserId: actorUserId,
					updatedAt: now,
				},
			})
			.returning()
		return { enabled: row?.paymentsEnabled ?? input.enabled }
	}

	async getAltPayNet(): Promise<StatusDto> {
		const [row] = await db
			.select()
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return { enabled: row?.altpaynetEnabled ?? true }
	}

	async setAltPayNet(input: SetInput, actorUserId: string): Promise<StatusDto> {
		const now = new Date()
		const [row] = await db
			.insert(platformModuleFlags)
			.values({
				id: PLATFORM_MODULE_FLAGS_ROW_ID,
				altpaynetEnabled: input.enabled,
				updatedByUserId: actorUserId,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: platformModuleFlags.id,
				set: {
					altpaynetEnabled: input.enabled,
					updatedByUserId: actorUserId,
					updatedAt: now,
				},
			})
			.returning()
		this.log.log(`AltPayNet set to ${input.enabled ? "enabled" : "disabled"} by ${actorUserId}`)
		return { enabled: row?.altpaynetEnabled ?? input.enabled }
	}

	async getEnpApproveLimit(): Promise<StatusDto> {
		const [row] = await db
			.select()
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return { enabled: row?.enpApproveLimitEnabled ?? false }
	}

	async setEnpApproveLimit(input: SetInput, actorUserId: string): Promise<StatusDto> {
		const now = new Date()
		const [row] = await db
			.insert(platformModuleFlags)
			.values({
				id: PLATFORM_MODULE_FLAGS_ROW_ID,
				enpApproveLimitEnabled: input.enabled,
				updatedByUserId: actorUserId,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: platformModuleFlags.id,
				set: {
					enpApproveLimitEnabled: input.enabled,
					updatedByUserId: actorUserId,
					updatedAt: now,
				},
			})
			.returning()
		return { enabled: row?.enpApproveLimitEnabled ?? input.enabled }
	}

	async getQueuedSignerAdmission(): Promise<StatusDto> {
		const [row] = await db
			.select()
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return { enabled: row?.queuedSignerAdmissionEnabled ?? false }
	}

	async setQueuedSignerAdmission(input: SetInput, actorUserId: string): Promise<StatusDto> {
		const now = new Date()
		const [row] = await db
			.insert(platformModuleFlags)
			.values({
				id: PLATFORM_MODULE_FLAGS_ROW_ID,
				queuedSignerAdmissionEnabled: input.enabled,
				updatedByUserId: actorUserId,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: platformModuleFlags.id,
				set: {
					queuedSignerAdmissionEnabled: input.enabled,
					updatedByUserId: actorUserId,
					updatedAt: now,
				},
			})
			.returning()
		this.log.log(
			`Queued signer admission set to ${input.enabled ? "enabled" : "disabled"} by ${actorUserId}`
		)
		return { enabled: row?.queuedSignerAdmissionEnabled ?? input.enabled }
	}

	async getPostpaidBilling(): Promise<StatusDto> {
		const [row] = await db
			.select()
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return { enabled: row?.postpaidBillingEnabled ?? true }
	}

	async setPostpaidBilling(input: SetInput, actorUserId: string): Promise<StatusDto> {
		const now = new Date()
		const [row] = await db
			.insert(platformModuleFlags)
			.values({
				id: PLATFORM_MODULE_FLAGS_ROW_ID,
				postpaidBillingEnabled: input.enabled,
				updatedByUserId: actorUserId,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: platformModuleFlags.id,
				set: {
					postpaidBillingEnabled: input.enabled,
					updatedByUserId: actorUserId,
					updatedAt: now,
				},
			})
			.returning()
		this.log.log(
			`Postpaid billing set to ${input.enabled ? "enabled" : "disabled"} by ${actorUserId}`
		)
		return { enabled: row?.postpaidBillingEnabled ?? input.enabled }
	}

	async getPostpaidStatementPayment(): Promise<StatusDto> {
		const [row] = await db
			.select()
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return { enabled: row?.postpaidStatementPaymentEnabled ?? false }
	}

	async setPostpaidStatementPayment(input: SetInput, actorUserId: string): Promise<StatusDto> {
		const now = new Date()
		const [row] = await db
			.insert(platformModuleFlags)
			.values({
				id: PLATFORM_MODULE_FLAGS_ROW_ID,
				postpaidStatementPaymentEnabled: input.enabled,
				updatedByUserId: actorUserId,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: platformModuleFlags.id,
				set: {
					postpaidStatementPaymentEnabled: input.enabled,
					updatedByUserId: actorUserId,
					updatedAt: now,
				},
			})
			.returning()
		this.log.log(
			`Postpaid statement payment set to ${input.enabled ? "enabled" : "disabled"} by ${actorUserId}`
		)
		return { enabled: row?.postpaidStatementPaymentEnabled ?? input.enabled }
	}

	async getDailyLiveness(): Promise<StatusDto> {
		const [row] = await db
			.select()
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return { enabled: row?.dailyLivenessEnabled ?? false }
	}

	async setDailyLiveness(input: SetInput, actorUserId: string): Promise<StatusDto> {
		const now = new Date()
		const [row] = await db
			.insert(platformModuleFlags)
			.values({
				id: PLATFORM_MODULE_FLAGS_ROW_ID,
				dailyLivenessEnabled: input.enabled,
				updatedByUserId: actorUserId,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: platformModuleFlags.id,
				set: {
					dailyLivenessEnabled: input.enabled,
					updatedByUserId: actorUserId,
					updatedAt: now,
				},
			})
			.returning()
		this.log.log(
			`Daily liveness set to ${input.enabled ? "enabled" : "disabled"} by ${actorUserId}`
		)
		return { enabled: row?.dailyLivenessEnabled ?? input.enabled }
	}

	async getEmailMfaDefault(): Promise<StatusDto> {
		const [row] = await db
			.select()
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return { enabled: row?.emailMfaDefaultEnabled ?? true }
	}

	async setEmailMfaDefault(input: SetInput, actorUserId: string): Promise<StatusDto> {
		const now = new Date()
		const row = await db.transaction(async tx => {
			const [flags] = await tx
				.insert(platformModuleFlags)
				.values({
					id: PLATFORM_MODULE_FLAGS_ROW_ID,
					emailMfaDefaultEnabled: input.enabled,
					updatedByUserId: actorUserId,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					target: platformModuleFlags.id,
					set: {
						emailMfaDefaultEnabled: input.enabled,
						updatedByUserId: actorUserId,
						updatedAt: now,
					},
				})
				.returning()

			await tx.update(users).set({ emailMfaEnabled: input.enabled, updatedAt: now })

			if (!input.enabled) {
				await tx
					.update(sessions)
					.set({ mfaRequiredAt: null, mfaVerifiedAt: now, updatedAt: now })
					.where(and(isNotNull(sessions.mfaRequiredAt), isNull(sessions.mfaVerifiedAt)))
			}
			return flags
		})

		invalidateEmailMfaPreferenceCache()
		this.log.log(
			`Email MFA default set to ${input.enabled ? "enabled" : "disabled"} for all users by ${actorUserId}`
		)
		return { enabled: row?.emailMfaDefaultEnabled ?? input.enabled }
	}
}
