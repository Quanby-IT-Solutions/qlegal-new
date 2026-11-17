"use server"

import { revalidatePath, updateTag } from "next/cache"

import { PUBLIC_PROFILE_ID_PATTERN } from "@repo/contracts"

import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { publicProfilePath } from "@/features/public-profile/lib/public-profile-links"

import { publicProfileCacheTag } from "./public-profile-cache-tag"

/**
 * Drops one professional's cached `/u` profile right after a certificate review changes what they
 * may offer (T-007: revoke, and a superadmin re-approval). The cached value is the backend's
 * public profile for 60 s (`cached-public-profile.ts`); without this a fresh visit could still
 * show the Notarization tab for up to a minute. The backend refuses notarization either way.
 *
 * Only an admin or superadmin session may call it (checked against the backend's own session
 * read, never the client), so it can not be used to churn the cache. It reveals nothing.
 */
export async function refreshPublicProfile(userId: string): Promise<{ refreshed: boolean }> {
	if (!PUBLIC_PROFILE_ID_PATTERN.test(userId)) return { refreshed: false }
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "admin" && profile?.role !== "super_admin") return { refreshed: false }
	updateTag(publicProfileCacheTag(userId))
	revalidatePath(publicProfilePath(userId))
	return { refreshed: true }
}
