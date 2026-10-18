import { eq } from "drizzle-orm"

import { users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { brandById, isBrandId, type Brand, type BrandId } from "./brand"
import { currentBrandOrNull } from "./brand-context"

/**
 * The brand to write something *for this user* as.
 *
 * The request wins: it is where the user is right now, and with one account behind two
 * doors that is the only thing that is actually true at the moment of writing. Outside a
 * request — a cron, a webhook, a queued email — the account's stamped brand is the best
 * available answer, and the default only applies to accounts that predate the stamp.
 */
export async function brandForUser(userId: string): Promise<Brand> {
	const live = currentBrandOrNull()
	if (live) return live
	return brandById(await signupBrandOf(userId))
}

/** The brand an account was first seen on, or null when it predates the stamp. */
export async function signupBrandOf(userId: string): Promise<BrandId | null> {
	const id = userId.trim()
	if (!id) return null
	try {
		const [row] = await db
			.select({ signupBrand: users.signupBrand })
			.from(users)
			.where(eq(users.id, id))
			.limit(1)
		return isBrandId(row?.signupBrand) ? row.signupBrand : null
	} catch {
		// A brand is decoration on top of whatever the caller was doing. Failing to read one
		// must never fail the thing being written.
		return null
	}
}

/**
 * Records the brand an account was first seen on, once.
 *
 * **Never overwritten.** This is the fallback for work that happens with no request
 * attached, not a claim about where the user belongs — the same account can sign in at
 * either door, and the door they used last is not more true than the first.
 */
export async function stampSignupBrand(userId: string, brand: Brand): Promise<void> {
	const id = userId.trim()
	if (!id) return
	try {
		const existing = await signupBrandOf(id)
		if (existing) return
		await db
			.update(users)
			.set({ signupBrand: brand.id, updatedAt: new Date() })
			.where(eq(users.id, id))
	} catch {
		// Same reason as above: best effort, never the reason a request fails.
	}
}
