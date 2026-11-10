/**
 * Find a Notary / Find a Lawyer text search: match the professional's name only.
 * Practice areas (e.g. Labor Law) stay on the Specialization filter, not this box.
 */
export function matchesDirectoryNameSearch(
	name: { firstName: string; lastName: string },
	query: string
): boolean {
	const q = query.trim().toLowerCase()
	if (!q) return true

	const fullName = `${name.firstName} ${name.lastName}`.trim().toLowerCase()
	return fullName.includes(q)
}
