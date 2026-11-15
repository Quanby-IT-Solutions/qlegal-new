import type { VerifierViewMode, VerifierViewState } from "@repo/contracts"

import type { QsignDocumentAccessRow } from "./qsign-document-access.lookup"

const HOUR_MS = 60 * 60_000

/** Window length for the time-boxed choices, counted from when the setting is chosen. */
const WINDOW_MS: Partial<Record<VerifierViewMode, number>> = {
	"24h": 24 * HOUR_MS,
	"1w": 7 * 24 * HOUR_MS,
}

/** Expiry to store for a newly chosen mode: a window end, or null for always / off. */
export function verifierViewExpiryFor(mode: VerifierViewMode, now: Date = new Date()): Date | null {
	const windowMs = WINDOW_MS[mode]
	return windowMs ? new Date(now.getTime() + windowMs) : null
}

/**
 * The setting as it applies right now. Rows sealed before the setting existed carry the
 * column default `always`. A `24h` / `1w` window that has run out reads as not allowed,
 * exactly like `off`, while still reporting the mode that was chosen.
 */
export function effectiveVerifierView(
	access: Pick<QsignDocumentAccessRow, "verifierViewMode" | "verifierViewExpiresAt">,
	now: Date = new Date()
): VerifierViewState {
	const mode: VerifierViewMode = access.verifierViewMode ?? "always"
	if (mode === "always") return { mode, expiresAt: null, allowed: true }
	if (mode === "off") return { mode, expiresAt: null, allowed: false }
	const expiresAt = access.verifierViewExpiresAt ?? null
	return {
		mode,
		expiresAt: expiresAt?.toISOString() ?? null,
		allowed: Boolean(expiresAt && expiresAt.getTime() > now.getTime()),
	}
}
