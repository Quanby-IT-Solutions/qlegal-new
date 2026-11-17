/** The data-cache tag for one professional's public profile; see `refresh-public-profile.ts`. */
export function publicProfileCacheTag(userId: string): string {
	return `public-profile:${userId}`
}
