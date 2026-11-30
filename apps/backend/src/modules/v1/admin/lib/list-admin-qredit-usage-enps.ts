import { and, eq, ilike, or, type SQL } from "drizzle-orm"

import type { IntegrationQreditUsageEnp } from "@repo/contracts"
import { enpProfiles, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import {
	toQreditUsageEnp,
	type QreditUsageEnpRow,
} from "@/modules/v1/external-api/lib/qredit-usage"
import { enpInFirm } from "@/modules/v1/sub-orgs/lib/firm-scope"

function escapeLike(value: string): string {
	return value.replace(/[\\%_]/g, match => `\\${match}`)
}

export type ListAdminQreditUsageEnpsInput = {
	enpId?: string
	subOrgId?: string
	q?: string
}

function buildEnpFilters(input: ListAdminQreditUsageEnpsInput): SQL[] {
	const filters: SQL[] = []
	if (input.enpId?.trim()) {
		filters.push(eq(enpProfiles.userId, input.enpId.trim()))
	}
	if (input.subOrgId?.trim()) {
		filters.push(enpInFirm(input.subOrgId.trim()))
	}
	if (input.q?.trim()) {
		const raw = input.q.trim()
		const q = `%${escapeLike(raw)}%`
		filters.push(
			or(
				ilike(users.email, q),
				ilike(enpProfiles.firstName, q),
				ilike(enpProfiles.middleName, q),
				ilike(enpProfiles.lastName, q),
				ilike(enpProfiles.rollNo, q),
				eq(enpProfiles.userId, raw)
			)!
		)
	}
	return filters
}

/** Every ENP matching Accounting filters (including those with no period usage). */
export async function listAdminQreditUsageEnps(
	input: ListAdminQreditUsageEnpsInput
): Promise<IntegrationQreditUsageEnp[]> {
	const filters = buildEnpFilters(input)
	const where = filters.length > 0 ? and(...filters) : undefined

	const rows = await db
		.select({
			enpId: enpProfiles.userId,
			enpEmail: users.email,
			enpPrefix: enpProfiles.prefix,
			enpFirstName: enpProfiles.firstName,
			enpMiddleName: enpProfiles.middleName,
			enpLastName: enpProfiles.lastName,
			enpSuffix: enpProfiles.suffix,
			enpRollNo: enpProfiles.rollNo,
		})
		.from(enpProfiles)
		.innerJoin(users, eq(users.id, enpProfiles.userId))
		.where(where)

	return (rows as QreditUsageEnpRow[]).map(toQreditUsageEnp)
}
