/**
 * Read-only preflight for adopting firm-ENP company billing accounts into firm-shared ownership.
 *
 * Usage (from repo root):
 *   pnpm -F @repo/db db:report-firm-billing-adopt
 *
 * Loads DATABASE_URL from packages/db/.env, apps/backend/.env, or the environment.
 */
import { resolve } from "node:path"
import { config } from "dotenv"
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm"

import { createDBClient } from "../src/client.js"
import { clientBillingAccounts, enpProfiles, subOrgs, users } from "../src/schema.js"
import {
	planAdoptFirmEnpBillingRenames,
	type AdoptBillingAccountInput,
} from "./lib/adopt-firm-enp-billing.ts"

config({ path: resolve(process.cwd(), "packages/db/.env") })
config({ path: resolve(process.cwd(), "apps/backend/.env") })
config({ path: resolve(process.cwd(), ".env") })
config()

async function managedFirmIdForEnp(
	db: ReturnType<typeof createDBClient>,
	enp: { subOrgId: string; firmSubOrgId: string | null }
): Promise<string | null> {
	async function ownerIsSubOrgAdmin(firmId: string): Promise<boolean> {
		const [row] = await db
			.select({
				kind: subOrgs.kind,
				deletedAt: subOrgs.deletedAt,
				platformRole: users.platformRole,
			})
			.from(subOrgs)
			.innerJoin(users, eq(subOrgs.ownerId, users.id))
			.where(eq(subOrgs.id, firmId))
			.limit(1)
		return Boolean(row && row.kind === "firm" && !row.deletedAt && row.platformRole === "sub_org_admin")
	}

	if (enp.firmSubOrgId && (await ownerIsSubOrgAdmin(enp.firmSubOrgId))) {
		return enp.firmSubOrgId
	}
	if (await ownerIsSubOrgAdmin(enp.subOrgId)) return enp.subOrgId
	return null
}

async function main(): Promise<void> {
	if (!process.env.DATABASE_URL?.trim()) {
		console.error("DATABASE_URL is required")
		process.exit(1)
	}

	const db = createDBClient()

	const companyAccounts = await db
		.select({
			id: clientBillingAccounts.id,
			enpUserId: clientBillingAccounts.enpUserId,
			companyName: clientBillingAccounts.companyName,
			status: clientBillingAccounts.status,
			updatedAt: clientBillingAccounts.updatedAt,
			createdAt: clientBillingAccounts.createdAt,
			workspaceSubOrgId: clientBillingAccounts.workspaceSubOrgId,
		})
		.from(clientBillingAccounts)
		.where(
			and(
				isNotNull(clientBillingAccounts.enpUserId),
				sql`${clientBillingAccounts.companyName} IS NOT NULL AND length(trim(${clientBillingAccounts.companyName})) > 0`
			)
		)

	const migrating: AdoptBillingAccountInput[] = []
	const firmNames = new Map<string, string>()

	for (const account of companyAccounts) {
		if (!account.enpUserId || !account.companyName) continue
		const [enp] = await db
			.select({
				subOrgId: enpProfiles.subOrgId,
				firmSubOrgId: enpProfiles.firmSubOrgId,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, account.enpUserId))
			.limit(1)
		if (!enp) continue
		const firmId = await managedFirmIdForEnp(db, enp)
		if (!firmId) continue

		const [person] = await db
			.select({ name: users.name })
			.from(users)
			.where(eq(users.id, account.enpUserId))
			.limit(1)

		if (!firmNames.has(firmId)) {
			const [firm] = await db
				.select({ name: subOrgs.name })
				.from(subOrgs)
				.where(eq(subOrgs.id, firmId))
				.limit(1)
			firmNames.set(firmId, firm?.name ?? firmId)
		}

		migrating.push({
			id: account.id,
			companyName: account.companyName,
			enpUserId: account.enpUserId,
			enpDisplayName: person?.name ?? "",
			status: account.status,
			updatedAt: account.updatedAt,
			createdAt: account.createdAt,
			firmId,
		})
	}

	const existingFirmShared = await db
		.select({
			firmId: clientBillingAccounts.workspaceSubOrgId,
			companyName: clientBillingAccounts.companyName,
		})
		.from(clientBillingAccounts)
		.where(
			and(
				isNull(clientBillingAccounts.enpUserId),
				isNotNull(clientBillingAccounts.workspaceSubOrgId),
				sql`${clientBillingAccounts.companyName} IS NOT NULL AND length(trim(${clientBillingAccounts.companyName})) > 0`
			)
		)

	const plan = planAdoptFirmEnpBillingRenames(
		migrating,
		existingFirmShared
			.filter((row): row is { firmId: string; companyName: string } =>
				Boolean(row.firmId && row.companyName)
			)
			.map(row => ({ firmId: row.firmId!, companyName: row.companyName! }))
	)

	const firmSharedAfter = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(clientBillingAccounts)
		.where(
			and(
				isNull(clientBillingAccounts.enpUserId),
				isNotNull(clientBillingAccounts.workspaceSubOrgId)
			)
		)

	console.log("=== Firm ENP billing adopt preflight (read-only) ===")
	console.log(`ENP-owned company accounts eligible to migrate: ${migrating.length}`)
	console.log(`Would keep original company name: ${plan.keepNameAccountIds.length}`)
	console.log(`Would rename for collisions: ${plan.renames.length}`)
	console.log(`Current firm-shared company accounts: ${firmSharedAfter[0]?.n ?? 0}`)
	console.log("")

	const byFirm = new Map<string, AdoptBillingAccountInput[]>()
	for (const account of migrating) {
		const list = byFirm.get(account.firmId) ?? []
		list.push(account)
		byFirm.set(account.firmId, list)
	}

	for (const [firmId, accounts] of byFirm) {
		console.log(`Firm: ${firmNames.get(firmId) ?? firmId} (${firmId}) — ${accounts.length} account(s)`)
	}
	console.log("")

	if (plan.renames.length > 0) {
		console.log("Collision renames:")
		for (const rename of plan.renames) {
			const account = migrating.find(row => row.id === rename.accountId)
			const firmLabel = account ? (firmNames.get(account.firmId) ?? account.firmId) : "?"
			console.log(
				`  [${firmLabel}] ${rename.fromName} → ${rename.toName} (account ${rename.accountId})`
			)
		}
	} else {
		console.log("No company-name collisions requiring renames.")
	}

	console.log("")
	console.log("Sample firm-shared rows (current):")
	const sample = await db
		.select({
			id: clientBillingAccounts.id,
			companyName: clientBillingAccounts.companyName,
			workspaceSubOrgId: clientBillingAccounts.workspaceSubOrgId,
			status: clientBillingAccounts.status,
		})
		.from(clientBillingAccounts)
		.where(
			and(
				isNull(clientBillingAccounts.enpUserId),
				isNotNull(clientBillingAccounts.workspaceSubOrgId)
			)
		)
		.limit(10)
	if (sample.length === 0) {
		console.log("  (none yet)")
	} else {
		for (const row of sample) {
			console.log(`  ${row.companyName} [${row.status}] firm=${row.workspaceSubOrgId} id=${row.id}`)
		}
	}
}

main().catch(error => {
	console.error(error)
	process.exit(1)
})
