import type { RegistryAct as RegistryActApi } from "@repo/contracts"

import type { DCStatus, RegistryAct, RegistryPrincipal, SCSyncStatus } from "./fixtures"

function mapDcStatus(api: RegistryActApi): DCStatus {
	if (api.documentUrl?.trim()) return "uploaded"
	return "pending"
}

function mapScSync(api: RegistryActApi): SCSyncStatus {
	switch (api.scStatus) {
		case "synced":
		case "approved":
			return "synced"
		case "sync_failed":
		case "rejected":
			return "failed"
		case "draft":
			return "not_started"
		case "pending_upload":
		case "uploaded":
		case "pending_review":
		default:
			return "pending"
	}
}

function splitParties(api: RegistryActApi): { principals: RegistryPrincipal[]; witnesses: string[] } {
	const principals: RegistryPrincipal[] = []
	const witnesses: string[] = []
	for (const p of api.parties) {
		if (/\bwitness\b/i.test(p.role)) witnesses.push(p.name)
		else principals.push({ name: p.name, role: p.role })
	}
	return { principals, witnesses }
}

function formatLocation(api: RegistryActApi): string {
	const book = api.bookNo?.trim()
	const page = api.pageNo?.trim()
	if (book || page) return [`Book ${book ?? "—"}`, `Page ${page ?? "—"}`].join(" · ")
	return "—"
}

function timestampIso(value: RegistryActApi["updatedAt"]): string | null {
	if (value == null) return null
	if (typeof value === "string") return value
	if (value instanceof Date) return value.toISOString()
	return null
}

/** Maps API {@link RegistryActApi} to the richer row model used by the registry table UI. */
export function mapApiRegistryActToRow(api: RegistryActApi): RegistryAct {
	const { principals, witnesses } = splitParties(api)
	const dcStatus = mapDcStatus(api)
	const scSync = mapScSync(api)

	return {
		id: api.id,
		registryNo: api.actNumber,
		date: api.executedAt.slice(0, 10),
		documentTitle: api.title,
		actType: api.actType,
		fee: api.feePhp ?? 0,
		dcStatus,
		scSync,
		nrid: api.scExternalRef?.trim() || "—",
		nrn: api.actNumber,
		principals,
		witnesses,
		location: formatLocation(api),
		dcVaultLink: api.documentUrl ?? "",
		doconchainProjectUuid: api.doconchainProjectUuid ?? null,
		scFailureReason: api.scRejectionReason,
		scFailureTimestamp:
			scSync === "failed"
				? api.scSubmittedAt ?? api.scSyncedAt ?? timestampIso(api.updatedAt)
				: null,
		pdfUploadPending: !api.documentUrl?.trim(),
		commissionInactive: false,
	}
}
