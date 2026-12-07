/**
 * `hyperverge_transactions` rows a super admin recorded by hand for an ID HyperVerge does not
 * support. They have no HyperVerge transaction ID, so every HyperVerge Logs/Results lookup and
 * sync must skip them; their `ocr_json` carries the admin-entered fields in the shape the
 * extractors already read.
 */
export const ADMIN_MANUAL_IDENTITY_SOURCE = "admin_manual" as const

export function isAdminManualIdentityRaw(raw: unknown): boolean {
	return (
		!!raw &&
		typeof raw === "object" &&
		!Array.isArray(raw) &&
		(raw as Record<string, unknown>).source === ADMIN_MANUAL_IDENTITY_SOURCE
	)
}
