export const QLEGAL_ONLY_MEMBER_PREFIX = "qlegal:"

export function qlegalOnlyMemberId(email: string): string {
	return `${QLEGAL_ONLY_MEMBER_PREFIX}${email.trim().toLowerCase()}`
}

export function emailFromQlegalOnlyMemberId(id: string): string | null {
	if (!id.startsWith(QLEGAL_ONLY_MEMBER_PREFIX)) return null
	const email = id.slice(QLEGAL_ONLY_MEMBER_PREFIX.length).trim().toLowerCase()
	return email || null
}
