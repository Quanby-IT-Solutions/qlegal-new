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

/** Max enterprise tree depth in levels (root = 1). Mirrors the `sub_orgs_prevent_cycle` trigger. */
export const ENTERPRISE_MAX_LEVELS = 3

/** Number of levels a path spans: `/root` = 1, `/root/child` = 2. */
export function levelsFromPath(path: string): number {
	return path.split("/").filter(Boolean).length
}

/** Root id of a materialized path (the first segment). */
export function rootIdFromPath(path: string): string {
	return path.split("/").find(Boolean) ?? ""
}

/**
 * Whether placing a subtree under `parentPath` keeps the tree within {@link ENTERPRISE_MAX_LEVELS}.
 * `subtreeExtraLevels` is how many levels sit below the moved node (0 for a leaf).
 */
export function fitsMaxDepth(parentPath: string | null, subtreeExtraLevels = 0): boolean {
	const parentLevels = parentPath ? levelsFromPath(parentPath) : 0
	return parentLevels + 1 + subtreeExtraLevels <= ENTERPRISE_MAX_LEVELS
}

/** Deepest descendant below `nodePath`, in levels relative to the node (0 for a leaf). */
export function subtreeExtraLevels(nodePath: string, descendantPaths: string[]): number {
	const base = levelsFromPath(nodePath)
	let extra = 0
	for (const path of descendantPaths) {
		if (!isSameOrDescendantPath(nodePath, path)) continue
		extra = Math.max(extra, levelsFromPath(path) - base)
	}
	return extra
}
