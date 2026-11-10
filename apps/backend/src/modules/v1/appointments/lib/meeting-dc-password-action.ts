/**
 * Decide whether a meeting DocOnChain project can be reused, must be recreated so
 * `document_password` reaches DocOnChain (/Encrypt), or is past repair.
 *
 * DocOnChain only encrypts the sealed PDF when `document_password` is set at create time.
 * Writing a password into our DB later does not encrypt an existing project.
 */
export type MeetingDcPasswordAction =
	| { action: "reuse" }
	| {
			action: "recreate"
			reason: "missing_password_before_plot" | "missing_password_after_plot_unsealed"
	  }
	| { action: "fail"; reason: "missing_password_sealed" }

export function decideMeetingDcPasswordAction(row: {
	documentPassword?: string | null
	plotCompletedAt?: Date | null
	notarizedFileObjectId?: string | null
	status?: string | null
}): MeetingDcPasswordAction {
	if (row.documentPassword?.trim()) return { action: "reuse" }

	const sealed =
		Boolean(row.notarizedFileObjectId?.trim()) ||
		row.status === "completed" ||
		row.status === "notarized"

	if (sealed) return { action: "fail", reason: "missing_password_sealed" }

	if (row.plotCompletedAt) {
		return { action: "recreate", reason: "missing_password_after_plot_unsealed" }
	}

	return { action: "recreate", reason: "missing_password_before_plot" }
}
