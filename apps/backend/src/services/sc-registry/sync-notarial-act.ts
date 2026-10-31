import { Logger } from "@nestjs/common"

import { isNotarialPrincipalRole, isNotarialWitnessRole } from "@repo/contracts"

import { isScCommissionStatusBlocked } from "@/modules/v1/auth-profile/lib/enp-commission-validation"
import { persistEnpScCommissionStatus } from "@/modules/v1/auth-profile/lib/sync-enp-sc-commission-status"

import {
	formatScDate,
	getSupremeCourtAccessToken,
	isCompleteScAddress,
	mapRegistryActTypeToSc,
	queryNotaryCommissionStatus,
	resolveModeOfNotarization,
	scNormalizeId,
	submitConsolidatedNotarialAct,
	supremeCourtIsConfigured,
	uploadNotarialPdfToSupremeCourt,
	type ScAddress,
	type ScConsolidatedPayload,
} from "./supreme-court-client.js"

const log = new Logger("syncNotarialActToSupremeCourt")

export type SyncNotarialActParty = { name: string; role: string; address?: ScAddress | null }

/** Minimal act shape aligned with legacy `syncNotarialActToSupremeCourt` input. */
export type SyncNotarialActInput = {
	externalActId: string
	actType: string
	title: string
	parties: SyncNotarialActParty[]
	executedAt: Date | string
	updatedAt?: Date | string
	bookNo?: string | null
	pageNo?: string | null
	description?: string | null
	/** Appointment `session_mode` — drives SC `modeOfNotarization`. */
	sessionMode?: "remote" | "in_person" | "hybrid" | null
	notaryFacilityNumber: string
	notaryPublicNumber: string
	rollNumber: string
	/** When set, persists the live SC `/cs` status on successful commission check. */
	enpUserId?: string
	documentFile?: Buffer | null
	documentFileName?: string | null
}

export type ScUploadOutcome =
	| { status: "uploaded"; fileKeys: string[] }
	| { status: "failed"; error: string }
	| { status: "missing_pdf" }

export type SyncResult = {
	notarialRegistryID: string
	notarialRegistryNumber: string
	stub?: boolean
	upload?: ScUploadOutcome
}

function isPrincipal(p: SyncNotarialActParty): boolean {
	return isNotarialPrincipalRole(p.role)
}

function isWitness(p: SyncNotarialActParty): boolean {
	return isNotarialWitnessRole(p.role)
}

function missingAddressNames(parties: SyncNotarialActParty[]): string[] {
	return parties.filter(p => !isCompleteScAddress(p.address)).map(p => p.name.trim() || "(unnamed)")
}

/** Party's own address; missing parts are sent blank (never the notary's address). */
function scAddressOrBlank(address: ScAddress | null | undefined): ScAddress {
	return {
		homeStreet: address?.homeStreet?.trim() ?? "",
		barangay: address?.barangay?.trim() ?? "",
		cityProvince: address?.cityProvince?.trim() ?? "",
	}
}

/**
 * Each principal/witness is sent with their own `homeStreet`, `barangay`, and `cityProvince`.
 * Missing addresses are sent blank and logged rather than blocking sync.
 */
export function buildScPartyLists(parties: SyncNotarialActParty[]): {
	listOfPrincipals: ScConsolidatedPayload["listOfPrincipals"]
	listOfWitness: ScConsolidatedPayload["listOfWitness"]
} {
	const principals = parties.filter(isPrincipal)
	const witnesses = parties.filter(isWitness)

	if (principals.length === 0 || principals.some(p => !p.name.trim())) {
		throw new Error("Principal name is required before Supreme Court sync.")
	}

	const missing = [
		...missingAddressNames(principals).map(n => `${n} (principal)`),
		...missingAddressNames(witnesses).map(n => `${n} (witness)`),
	]
	if (missing.length > 0) {
		log.warn(`SC sync sending blank/partial address for: ${missing.join(", ")}`)
	}

	return {
		listOfPrincipals: principals.map(p => ({
			principalName: p.name.trim(),
			principalAddress: scAddressOrBlank(p.address),
		})),
		listOfWitness: witnesses.map(w => ({
			witnessName: w.name.trim(),
			witnessAddress: scAddressOrBlank(w.address),
		})),
	}
}

function requirePositiveInt(value: string | null | undefined, label: string): number {
	const n = Number.parseInt(value?.trim() ?? "", 10)
	if (!Number.isFinite(n) || n <= 0) {
		throw new Error(`Notarial ${label} number is required before Supreme Court sync.`)
	}
	return n
}

/** SC 3-step upload for an act that already has an NRN; never throws. */
export async function uploadActDocumentToSupremeCourt(args: {
	token: string
	nrn: string
	actType: string
	documentFile?: Buffer | null
	documentFileName?: string | null
}): Promise<ScUploadOutcome> {
	const fileName = args.documentFileName?.trim()
	if (!args.documentFile?.length || !fileName) return { status: "missing_pdf" }
	try {
		const { fileKeys } = await uploadNotarialPdfToSupremeCourt({
			token: args.token,
			nrn: args.nrn,
			pdfBytes: args.documentFile,
			fileName,
			notarialDocumentType: mapRegistryActTypeToSc(args.actType),
		})
		return { status: "uploaded", fileKeys }
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e)
		log.warn(`SC document upload failed for ${args.nrn}: ${msg.slice(0, 240)}`)
		return { status: "failed", error: msg.slice(0, 1000) }
	}
}

/**
 * Sync one notarial act to the Supreme Court eNotarization API (ENF(P) Guide v1.1).
 * Steps: validate → commission check → consolidated create → document upload (NRN-based).
 */
export async function syncNotarialActToSupremeCourt(
	input: SyncNotarialActInput
): Promise<SyncResult> {
	if (!supremeCourtIsConfigured()) {
		const stubNrid = `NRID-STUB-${input.externalActId.slice(0, 8).toUpperCase()}`
		const stubNrn = `NRN-STUB-${input.externalActId.slice(0, 8).toUpperCase()}`
		return {
			notarialRegistryID: stubNrid,
			notarialRegistryNumber: stubNrn,
			stub: true,
		}
	}

	const npn = scNormalizeId(input.notaryPublicNumber, "NPN-")
	const rn = scNormalizeId(input.rollNumber, "RN-")
	const nfn = scNormalizeId(input.notaryFacilityNumber, "NFN-")

	if (!npn || !rn) {
		throw new Error(
			"ENP profile must include roll number (RN) and notary public number (NPN) before Supreme Court sync."
		)
	}
	if (!nfn) {
		throw new Error(
			"SUPREME_COURT_NFN (Notary Facility Number) is required before Supreme Court sync."
		)
	}

	const bookNum = requirePositiveInt(input.bookNo, "book")
	const pageNum = requirePositiveInt(input.pageNo, "page")
	const { listOfPrincipals, listOfWitness } = buildScPartyLists(input.parties)

	const token = await getSupremeCourtAccessToken()
	const { rawStatus, normalizedStatus } = await queryNotaryCommissionStatus({ token, npn, rn })
	if (isScCommissionStatusBlocked(normalizedStatus)) {
		throw new Error(
			`Supreme Court reports commission status: ${rawStatus || "Inactive"}. Notarial acts are not allowed.`
		)
	}
	if (input.enpUserId) {
		await persistEnpScCommissionStatus(input.enpUserId, normalizedStatus)
	}

	const executedDate = formatScDate(input.executedAt)
	const updatedDate = formatScDate(input.updatedAt ?? input.executedAt)

	const consolidated: ScConsolidatedPayload = {
		notaryFacilityNumber: nfn,
		notaryPublicNumber: npn,
		rollNumber: rn,
		metaData: {
			dateNotarized: executedDate,
			notarialActType: mapRegistryActTypeToSc(input.actType),
			notarialPageNumber: pageNum,
			notarialBookNumber: bookNum,
			description: input.title.trim() || "Notarial act",
			modeOfNotarization: resolveModeOfNotarization(input.sessionMode),
			remarks: input.description?.trim() || input.title.trim() || "Notarial act",
			dateUpdated: updatedDate,
		},
		listOfPrincipals,
		listOfWitness,
	}

	const { nrid, nrn } = await submitConsolidatedNotarialAct(consolidated, token)

	const upload = nrn
		? await uploadActDocumentToSupremeCourt({
				token,
				nrn,
				actType: input.actType,
				documentFile: input.documentFile,
				documentFileName: input.documentFileName,
			})
		: ({ status: "failed", error: "SC did not return a notarialRegistryNumber" } as const)

	log.log(
		JSON.stringify({
			event: "sc_registry_sync_ok",
			externalActId: input.externalActId,
			nrid,
			nrn,
			upload: upload.status,
		})
	)

	return {
		notarialRegistryID: nrid,
		notarialRegistryNumber: nrn,
		upload,
	}
}
