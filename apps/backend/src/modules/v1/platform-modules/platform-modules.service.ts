import { Injectable } from "@nestjs/common"
import { eq } from "drizzle-orm"

import { platformModuleFlags } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Inputs, V1Outputs } from "@/config/contract-types"

import { PLATFORM_MODULE_FLAGS_ROW_ID } from "./lib/commission-applications-module"

type StatusDto = V1Outputs["platformModules"]["getCommissionApplications"]
type SetInput = V1Inputs["platformModules"]["setCommissionApplications"]

@Injectable()
export class PlatformModulesService {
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
}
