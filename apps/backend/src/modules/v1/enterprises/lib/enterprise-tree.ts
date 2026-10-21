/** Path of a node under an optional parent. Root nodes are `/${id}`. */
export function enterprisePath(id: string, parentPath: string | null): string {
	const own = `/${id}`
	if (!parentPath) return own
	return `${parentPath}${own}`
}

export function normalizeEnterprisePath(path: string | null | undefined, id: string): string {
	const trimmed = path?.trim()
	if (trimmed) return trimmed
	return `/${id}`
}

export function isSameOrDescendantPath(ancestorPath: string, candidatePath: string): boolean {
	return candidatePath === ancestorPath || candidatePath.startsWith(`${ancestorPath}/`)
}

export function depthFromPath(path: string): number {
	return Math.max(0, path.split("/").filter(Boolean).length - 1)
}
