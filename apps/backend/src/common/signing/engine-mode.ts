import { env } from "@/config/env.config"

export type QsignEngineMode = "remote" | "in-process"

/**
 * The only runtime distinction between in-process qsign and qsign-remote.
 * Other modules ask this function instead of reading DOCUMENT_SIGNING_PROVIDER.
 */
export function qsignEngineMode(): QsignEngineMode | null {
	if (env.DOCUMENT_SIGNING_PROVIDER === "qsign-remote") return "remote"
	if (env.DOCUMENT_SIGNING_PROVIDER === "qsign") return "in-process"
	return null
}

/** One boot line for remote mode. The host is the URL host only, never the path or a PEM. */
export function qsignRemoteLogLine(): string | null {
	if (qsignEngineMode() !== "remote") return null
	const base = env.QSIGN_API_BASE_URL?.trim()
	if (!base) return null
	try {
		return `QSIGN engine mode: remote (${new URL(base).host})`
	} catch {
		return null
	}
}
