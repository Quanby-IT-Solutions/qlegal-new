import { notarialBookLocationLabel, type RegistryAct as RegistryActApi } from "@repo/contracts"

import type { RegistryAct, RegistryPrincipal, SCSyncStatus } from "./fixtures"

function mapScSync(api: RegistryActApi): SCSyncStatus {
	const { nrid } = parseScExternalRefs(api.scExternalRef)
	// Row may already have a live NRID while status is still pending (e.g. client error after server sync).
	if (nrid !== "—" && !nrid.startsWith("NRID-STUB-")) return "synced"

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

/** Backend sentinel so older clients do not disable SC Sync on incomplete rows with no PDF. */
const INCOMPLETE_ENB_NO_PDF_SENTINEL = "incomplete-enb-no-notarized-pdf"

function realDocumentUrl(api: RegistryActApi): string {
	const raw = api.documentUrl?.trim() ?? ""
	if (!raw || raw === INCOMPLETE_ENB_NO_PDF_SENTINEL) return ""
	return raw
}

/** Incomplete acts never have a SoftCopy/notarized PDF — do not treat that as upload-pending. */
function mapPdfUploadPending(api: RegistryActApi): boolean {
	if ((api.completionStatus ?? "completed") === "incomplete") return false
	return !realDocumentUrl(api)
}

function formatPartyAddress(address: RegistryActApi["parties"][number]["address"]): string | null {
	if (!address) return null
	const line = [address.homeStreet, address.barangay, address.cityProvince]
		.map(part => part.trim())
		.filter(Boolean)
		.join(", ")
	return line || null
}

function splitParties(api: RegistryActApi): {
	principals: RegistryPrincipal[]
	witnesses: string[]
	witnessAddressByName: Record<string, string>
} {
	const principals: RegistryPrincipal[] = []
	const witnesses: string[] = []
	const witnessAddressByName: Record<string, string> = {}
	for (const p of api.parties) {
		if (/\bnotary\b/i.test(p.role)) continue
		if (/\bwitness\b/i.test(p.role)) {
			witnesses.push(p.name)
			const address = formatPartyAddress(p.address)
			if (address) witnessAddressByName[p.name.trim().toLowerCase()] = address
			continue
		}
		principals.push({ name: p.name, role: p.role, address: formatPartyAddress(p.address) })
	}
	return { principals, witnesses, witnessAddressByName }
}

/**
 * Where the parties were, from the one resolver the book PDF, print view and CSV also use: the lobby
 * geolocation, then the place on the appointment, then the places the client gave for each signer,
 * then the notarial book's own statement. Never the book and page number (QUA-622).
 */
function formatLocation(api: RegistryActApi): string {
	return notarialBookLocationLabel({
		notarizationLocation: api.notarizationLocation,
		appointmentLocation: api.appointmentLocation,
		partySigningLocations: api.partySigningLocations,
	})
}

function parseScExternalRefs(ref: string | null | undefined): { nrid: string; nrn: string } {
	const raw = ref?.trim()
	if (!raw) return { nrid: "—", nrn: "—" }
	if (raw.includes("|")) {
		const [nrid, nrn] = raw.split("|", 2)
		return {
			nrid: nrid?.trim() || "—",
			nrn: nrn?.trim() || "—",
		}
	}
	if (raw.startsWith("mock_sc_")) return { nrid: "—", nrn: "—" }
	return { nrid: raw, nrn: "—" }
}

function timestampIso(value: RegistryActApi["updatedAt"]): string | null {
	if (value === null || value === undefined) return null
	if (typeof value === "string") return value
	if (value instanceof Date) return value.toISOString()
	return null
}

/** Maps API {@link RegistryActApi} to the richer row model used by the registry table UI. */
export function mapApiRegistryActToRow(api: RegistryActApi): RegistryAct {
	const { principals, witnesses, witnessAddressByName } = splitParties(api)
	const scSync = mapScSync(api)
	const { nrid, nrn } = parseScExternalRefs(api.scExternalRef)

	return {
		id: api.id,
		registryNo: api.actNumber,
		entryNumber: api.entryNumber ?? null,
		completionStatus: api.completionStatus ?? "completed",
		incompleteReason: api.incompleteReason ?? null,
		incompleteCircumstances: api.incompleteCircumstances ?? null,
		voidRequestReason: api.voidRequestReason ?? null,
		voidRequestedAt: api.voidRequestedAt ?? null,
		voidRequestedByUserId: api.voidRequestedByUserId ?? null,
		voidRequestAttachmentFileId: api.voidRequestAttachmentFileId ?? null,
		voidReason: api.voidReason ?? null,
		executedAt: api.executedAt,
		date: api.executedAt.slice(0, 10),
		documentTitle: api.title,
		actType: api.actType,
		fee: api.feePhp ?? 0,
		quotedFeePhp: api.feePhp ?? null,
		edstAmountPhp: api.edstAmountPhp ?? null,
		feeRemarks: api.feeRemarks?.trim() || null,
		scSync,
		nrid,
		nrn,
		scEnvironment: api.scEnvironment ?? null,
		bookNo: api.bookNo ?? null,
		pageNo: api.pageNo ?? null,
		appointmentId: api.appointmentId ?? null,
		appointmentStatus: api.appointmentStatus ?? null,
		appointmentCancelReason: api.appointmentCancelReason?.trim() || null,
		appointmentPurpose: api.appointmentPurpose ?? null,
		purposeOfNotarization: api.purposeOfNotarization?.trim() || null,
		sessionMode: api.sessionMode ?? null,
		signingMode: api.signingMode ?? null,
		notarizationLocation: api.notarizationLocation ?? null,
		partySigningLocations: api.partySigningLocations ?? [],
		preSignedFacts: api.preSignedFacts ?? [],
		principals,
		witnessAddressByName,
		principalEnbSignatures: api.principalEnbSignatures ?? [],
		ienNotarialAttestations: api.ienNotarialAttestations ?? [],
		partyIdentityEvidence: api.partyIdentityEvidence ?? [],
		witnesses,
		location: formatLocation(api),
		appointmentLocation: api.appointmentLocation?.trim() || null,
		documentUrl: realDocumentUrl(api),
		documentFileObjectId: api.documentFileObjectId ?? null,
		projectUuid: api.doconchainProjectUuid?.trim() || null,
		documentCode: api.doconchainDocumentCode?.trim() || null,
		documentPassword: api.documentPassword?.trim() || null,
		qsignVerificationCode: api.qsignVerificationCode?.trim() || null,
		...(api.qsignRevisionNumber ? { qsignRevisionNumber: api.qsignRevisionNumber } : {}),
		scFailureReason: api.scRejectionReason,
		scFailureTimestamp:
			scSync === "failed"
				? (api.scSubmittedAt ?? api.scSyncedAt ?? timestampIso(api.updatedAt))
				: null,
		pdfUploadPending: mapPdfUploadPending(api),
		commissionInactive: false,
		enbAccessRequests: api.enbAccessRequests ?? [],
		storageExpiresAt: api.storageExpiresAt ?? "",
		storageStatus: api.storageStatus ?? "active",
		storageDaysRemaining: api.storageDaysRemaining ?? 90,
	}
}
