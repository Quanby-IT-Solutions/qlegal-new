import { canonicalRevisionDiffJson, type RevisionDiff } from "@repo/contracts"

/**
 * SHA-256 hex of the canonical diff JSON, exactly as the server computes it. Sent as
 * `confirmDiffHash` so a publish only goes through for the changes the admin reviewed.
 */
export async function revisionDiffHash(diff: RevisionDiff): Promise<string> {
	const bytes = new TextEncoder().encode(canonicalRevisionDiffJson(diff))
	const digest = await crypto.subtle.digest("SHA-256", bytes)
	return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("")
}

/** Same rule as the server: nothing an admin changed (system rows alone do not count). */
export function revisionDiffIsEmpty(diff: RevisionDiff): boolean {
	return (
		diff.affiants.length === 0 &&
		diff.sealCards.length === 0 &&
		diff.textOverlays.added + diff.textOverlays.removed + diff.textOverlays.changed === 0 &&
		!diff.system.some(entry => entry.field === "includeTextFields") &&
		(diff.certificate?.length ?? 0) === 0
	)
}
