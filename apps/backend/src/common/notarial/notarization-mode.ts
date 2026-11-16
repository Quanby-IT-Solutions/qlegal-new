import type { NotarialRenderMode } from "@repo/qsign-contracts/notarial-render"

export type QlegalSessionMode = "remote" | "in_person" | "hybrid"

/** In-person sessions are IEN. Remote, hybrid, and a missing mode are REN. */
export function mapQlegalNotarizationMode(
	sessionMode: QlegalSessionMode | null | undefined
): NotarialRenderMode {
	return sessionMode === "in_person" ? "IEN" : "REN"
}
