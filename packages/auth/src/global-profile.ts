import { eq, sql } from "drizzle-orm"

import type { DBClient } from "@repo/db/client"
import { globalProfileAccounts, globalProfiles, users } from "@repo/db/schema"

export type GlobalProfile = {
	id: string
	normalizedEmail: string
}

export type GlobalProfileAuthInput = {
	userId?: string | null
	email: string | null | undefined
	name?: string | null
	image?: string | null
	emailVerified?: boolean | null
	providerId?: string | null
	accountId?: string | null
}

export type GlobalProfileStore = {
	findGlobalProfileByAuthAccount?: (
		providerId: string,
		accountId: string
	) => Promise<GlobalProfile | null>
	findGlobalProfileByNormalizedEmail: (normalizedEmail: string) => Promise<GlobalProfile | null>
	createGlobalProfile: (data: {
		normalizedEmail: string
		email: string
		name: string
		image: string | null
		emailVerified: boolean
	}) => Promise<GlobalProfile>
	updateGlobalProfile: (
		globalProfileId: string,
		data: {
			email: string
			name: string
			image: string | null
			emailVerified: boolean
		}
	) => Promise<void>
	linkAuthAccount: (data: {
		globalProfileId: string
		providerId: string
		accountId: string
	}) => Promise<void>
	attachUserToGlobalProfile: (data: {
		userId: string
		globalProfileId: string
	}) => Promise<void>
}

export function normalizeGlobalProfileEmail(email: string | null | undefined): string | null {
	const normalized = email?.trim().toLowerCase()
	return normalized ? normalized : null
}

export async function ensureGlobalProfileForAuthUser(
	store: GlobalProfileStore,
	input: GlobalProfileAuthInput
): Promise<GlobalProfile | null> {
	const normalizedEmail = normalizeGlobalProfileEmail(input.email)
	if (!normalizedEmail) return null

	const providerId = input.providerId?.trim()
	const accountId = input.accountId?.trim()
	const existingByAccount =
		providerId && accountId && store.findGlobalProfileByAuthAccount
			? await store.findGlobalProfileByAuthAccount(providerId, accountId)
			: null
	const existingByEmail =
		existingByAccount ?? (await store.findGlobalProfileByNormalizedEmail(normalizedEmail))

	const profile =
		existingByEmail ??
		(await store.createGlobalProfile({
			normalizedEmail,
			email: input.email?.trim() ?? normalizedEmail,
			name: input.name?.trim() ?? "",
			image: input.image ?? null,
			emailVerified: input.emailVerified ?? true,
		}))

	if (existingByEmail) {
		await store.updateGlobalProfile(profile.id, {
			email: input.email?.trim() ?? normalizedEmail,
			name: input.name?.trim() ?? "",
			image: input.image ?? null,
			emailVerified: input.emailVerified ?? true,
		})
	}

	if (providerId && accountId) {
		await store.linkAuthAccount({
			globalProfileId: profile.id,
			providerId,
			accountId,
		})
	}

	if (input.userId) {
		await store.attachUserToGlobalProfile({
			userId: input.userId,
			globalProfileId: profile.id,
		})
	}

	return profile
}

export function createDrizzleGlobalProfileStore(db: DBClient): GlobalProfileStore {
	return {
		async findGlobalProfileByAuthAccount(providerId, accountId) {
			const [row] = await db
				.select({
					id: globalProfiles.id,
					normalizedEmail: globalProfiles.normalizedEmail,
				})
				.from(globalProfileAccounts)
				.innerJoin(globalProfiles, eq(globalProfiles.id, globalProfileAccounts.globalProfileId))
				.where(
					sql`${globalProfileAccounts.providerId} = ${providerId} and ${globalProfileAccounts.accountId} = ${accountId}`
				)
				.limit(1)
			return row ?? null
		},
		async findGlobalProfileByNormalizedEmail(normalizedEmail) {
			const [row] = await db
				.select({
					id: globalProfiles.id,
					normalizedEmail: globalProfiles.normalizedEmail,
				})
				.from(globalProfiles)
				.where(eq(globalProfiles.normalizedEmail, normalizedEmail))
				.limit(1)
			return row ?? null
		},
		async createGlobalProfile(data) {
			const [row] = await db
				.insert(globalProfiles)
				.values(data)
				.onConflictDoUpdate({
					target: globalProfiles.normalizedEmail,
					set: {
						email: data.email,
						name: data.name,
						image: data.image,
						emailVerified: data.emailVerified,
						updatedAt: new Date(),
					},
				})
				.returning({
					id: globalProfiles.id,
					normalizedEmail: globalProfiles.normalizedEmail,
				})
			if (row) return row

			const [existing] = await db
				.select({
					id: globalProfiles.id,
					normalizedEmail: globalProfiles.normalizedEmail,
				})
				.from(globalProfiles)
				.where(eq(globalProfiles.normalizedEmail, data.normalizedEmail))
				.limit(1)
			if (!existing) throw new Error("Unable to create global profile")
			return existing
		},
		async updateGlobalProfile(globalProfileId, data) {
			await db
				.update(globalProfiles)
				.set({
					email: data.email,
					name: sql`case when ${globalProfiles.name} = '' then ${data.name} else ${globalProfiles.name} end`,
					image: sql`coalesce(${globalProfiles.image}, ${data.image})`,
					emailVerified: sql`${globalProfiles.emailVerified} or ${data.emailVerified}`,
					updatedAt: new Date(),
				})
				.where(eq(globalProfiles.id, globalProfileId))
		},
		async linkAuthAccount(data) {
			await db
				.insert(globalProfileAccounts)
				.values(data)
				.onConflictDoUpdate({
					target: [globalProfileAccounts.providerId, globalProfileAccounts.accountId],
					set: {
						globalProfileId: data.globalProfileId,
						updatedAt: new Date(),
					},
				})
		},
		async attachUserToGlobalProfile(data) {
			await db
				.update(users)
				.set({
					globalProfileId: data.globalProfileId,
					updatedAt: new Date(),
				})
				.where(eq(users.id, data.userId))
		},
	}
}

/**
 * PAL-111: copy `users.email_verified` onto the user's global profile, in either direction.
 * `updateGlobalProfile` only ever raises the flag (`old OR new`); a verification (or a later
 * downgrade) of the user row must be able to set it exactly. No-op when the user has no profile.
 */
export async function syncGlobalProfileEmailVerified(
	db: Pick<DBClient, "update">,
	userId: string
): Promise<void> {
	await db
		.update(globalProfiles)
		.set({
			emailVerified: sql<boolean>`(select ${users.emailVerified} from ${users} where ${users.id} = ${userId})`,
			updatedAt: new Date(),
		})
		.where(
			sql`${globalProfiles.id} = (select ${users.globalProfileId} from ${users} where ${users.id} = ${userId})`
		)
}
