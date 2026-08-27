export function parseSecretaryStatusFilter(status: string | undefined): string[] {
	if (!status) return []
	return [
		...new Set(
			status
				.split(",")
				.map(value => value.trim())
				.filter(Boolean)
		),
	]
}
