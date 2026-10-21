import { Injectable } from "@nestjs/common"
import { and, desc, eq, gte, isNotNull, isNull, lt, sql } from "drizzle-orm"

import { DOCONCHAIN_CREDITS_PER_PROJECT, type DoconchainCreditUsageResult } from "@repo/contracts"
import {
	doconchainSubOrgInvites,
	enpProfiles,
	quicksignProjects,
	subOrgs,
	users,
} from "@repo/db/schema"

import { isDoconchainCreateProjectUuidShape } from "@/services/doconchain/lib/doconchain-project-uuid-shape"
import { db } from "@/common/database/database.client"

import { attributeDoconchainCredit } from "./lib/attribute-doconchain-credit"

const TRANSACTION_LIMIT = 150

function monthBounds(month: string): { start: Date; end: Date } {
	const [year, mon] = month.split("-").map(Number)
	if (!year || !mon) {
		const now = new Date()
		return {
			start: new Date(now.getFullYear(), now.getMonth(), 1),
			end: new Date(now.getFullYear(), now.getMonth() + 1, 1),
		}
	}
	return {
		start: new Date(year, mon - 1, 1),
		end: new Date(year, mon, 1),
	}
}

function resolveMonth(month?: string): string {
	if (!month || month === "all") return "all"
	return month
}

function monthKey(value: Date): string {
	const date = value instanceof Date ? value : new Date(value)
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}

@Injectable()
export class DoconchainCreditUsageService {
	async listForAdmin(input: { month?: string }): Promise<DoconchainCreditUsageResult> {
		const month = resolveMonth(input.month)
		const billableUuid = and(
			isNotNull(quicksignProjects.doconchainProjectUuid),
			sql`${quicksignProjects.doconchainProjectUuid} ~ '^[A-Za-z0-9_-]{8,32}$'`
		)
		const periodFilter =
			month === "all"
				? billableUuid
				: and(
						billableUuid,
						gte(quicksignProjects.createdAt, monthBounds(month).start),
						lt(quicksignProjects.createdAt, monthBounds(month).end)
					)

		const [vaultRows, projectRows, monthRows] = await Promise.all([
			db
				.select({ firmId: doconchainSubOrgInvites.qlegalSubOrgId })
				.from(doconchainSubOrgInvites)
				.where(
					and(
						isNull(doconchainSubOrgInvites.revokedAt),
						isNotNull(doconchainSubOrgInvites.qlegalSubOrgId)
					)
				),
			db
				.select({
					projectId: quicksignProjects.id,
					title: quicksignProjects.title,
					createdAt: quicksignProjects.createdAt,
					projectUuid: quicksignProjects.doconchainProjectUuid,
					enpName: users.name,
					enpEmail: users.email,
					firmId: enpProfiles.firmSubOrgId,
					firmName: subOrgs.name,
				})
				.from(quicksignProjects)
				.innerJoin(users, eq(users.id, quicksignProjects.enpUserId))
				.leftJoin(enpProfiles, eq(enpProfiles.userId, quicksignProjects.enpUserId))
				.leftJoin(subOrgs, eq(subOrgs.id, enpProfiles.firmSubOrgId))
				.where(periodFilter)
				.orderBy(desc(quicksignProjects.createdAt)),
			db
				.select({ createdAt: quicksignProjects.createdAt })
				.from(quicksignProjects)
				.where(billableUuid),
		])

		const vaultFirmIds = new Set(
			vaultRows.map(row => row.firmId).filter((id): id is string => Boolean(id))
		)
		const projects = projectRows.filter(row =>
			isDoconchainCreateProjectUuidShape(row.projectUuid ?? "")
		)

		const pools = new Map<string, DoconchainCreditUsageResult["pools"][number]>()
		const enterprises = new Map<string, DoconchainCreditUsageResult["enterprises"][number]>()
		let parentCredits = 0
		let subOrgCredits = 0

		for (const project of projects) {
			const attribution = attributeDoconchainCredit({
				firmId: project.firmId,
				firmName: project.firmName,
				vaultLinked: project.firmId ? vaultFirmIds.has(project.firmId) : false,
			})
			const credits = DOCONCHAIN_CREDITS_PER_PROJECT
			if (attribution.creditPool === "parent") parentCredits += credits
			else subOrgCredits += credits

			const pool = pools.get(attribution.poolKey) ?? {
				key: attribution.poolKey,
				name: attribution.poolName,
				kind: attribution.creditPool,
				projectCount: 0,
				credits: 0,
			}
			pool.projectCount += 1
			pool.credits += credits
			pools.set(attribution.poolKey, pool)

			const enterpriseKey = attribution.enterpriseId ?? "independent"
			const enterprise = enterprises.get(enterpriseKey) ?? {
				id: attribution.enterpriseId,
				name: attribution.enterpriseName,
				creditPool: attribution.creditPool,
				poolName: attribution.poolName,
				projectCount: 0,
				credits: 0,
			}
			enterprise.projectCount += 1
			enterprise.credits += credits
			enterprises.set(enterpriseKey, enterprise)
		}

		const availableMonths = [...new Set(monthRows.map(row => monthKey(row.createdAt)))].sort(
			(a, b) => b.localeCompare(a)
		)

		return {
			month,
			creditsPerProject: DOCONCHAIN_CREDITS_PER_PROJECT,
			months: availableMonths,
			summary: {
				projectCount: projects.length,
				credits: projects.length * DOCONCHAIN_CREDITS_PER_PROJECT,
				parentCredits,
				subOrgCredits,
			},
			pools: [...pools.values()].sort(
				(a, b) => b.credits - a.credits || a.name.localeCompare(b.name)
			),
			enterprises: [...enterprises.values()].sort(
				(a, b) => b.credits - a.credits || a.name.localeCompare(b.name)
			),
			transactions: projects.slice(0, TRANSACTION_LIMIT).map(project => {
				const attribution = attributeDoconchainCredit({
					firmId: project.firmId,
					firmName: project.firmName,
					vaultLinked: project.firmId ? vaultFirmIds.has(project.firmId) : false,
				})
				return {
					projectId: project.projectId,
					title: project.title,
					createdAt: project.createdAt.toISOString(),
					enpName: project.enpName,
					enpEmail: project.enpEmail,
					enterpriseName: attribution.enterpriseName,
					creditPool: attribution.creditPool,
					poolName: attribution.poolName,
					credits: DOCONCHAIN_CREDITS_PER_PROJECT,
				}
			}),
		}
	}
}
