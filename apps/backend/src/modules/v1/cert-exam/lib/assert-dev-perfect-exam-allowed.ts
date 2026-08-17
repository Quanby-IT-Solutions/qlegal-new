import { ORPCError } from "@orpc/server"

/**
 * Dev-perfect exam is permanently disabled in production — no flag can re-enable it (CFG-3).
 * `CERT_EXAM_DEV_ASSIST` only gates non-production environments.
 */
export function assertDevPerfectExamAllowed(opts: {
	nodeEnv: string | undefined
	devAssistFlag: string | undefined
}): void {
	if (opts.nodeEnv === "production") {
		throw new ORPCError("FORBIDDEN", {
			message: "Dev-perfect exam is permanently disabled in production.",
		})
	}

	if (opts.devAssistFlag !== "true") {
		throw new ORPCError("FORBIDDEN", {
			message: 'Dev-perfect exam requires CERT_EXAM_DEV_ASSIST="true".',
		})
	}
}
