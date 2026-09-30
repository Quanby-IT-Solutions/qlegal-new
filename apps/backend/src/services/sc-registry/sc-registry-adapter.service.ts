import { Injectable, Logger } from "@nestjs/common"

import { getSupremeCourtAccessToken, supremeCourtIsConfigured } from "./supreme-court-client.js"
import {
	syncNotarialActToSupremeCourt,
	uploadActDocumentToSupremeCourt,
	type ScUploadOutcome,
	type SyncNotarialActInput,
	type SyncNotarialActParty,
} from "./sync-notarial-act.js"

export interface ScRegistryEnpCredentials {
	npn: string
	rollNumber: string
	notaryFacilityNumber: string
}

export interface ScRegistrySubmitPayload {
	enpUserId?: string
	externalActId: string
	actNumber: string
	actType: string
	title: string
	parties: SyncNotarialActParty[]
	executedAtIso: string
	bookNo?: string | null
	pageNo?: string | null
	description?: string | null
	enp: ScRegistryEnpCredentials
	sessionMode?: "remote" | "in_person" | "hybrid" | null
	pdf?: { bytes: Buffer; fileName: string } | null
}

export interface ScRegistrySubmitResult {
	ok: boolean
	nrid?: string
	nrn?: string
	externalReference?: string
	error?: string
	stub?: boolean
	upload?: ScUploadOutcome
}

@Injectable()
export class ScRegistryAdapterService {
	private readonly log = new Logger(ScRegistryAdapterService.name)

	isConfigured(): boolean {
		return supremeCourtIsConfigured()
	}

	/** One act per call — delegates to {@link syncNotarialActToSupremeCourt}. */
	async submitAct(payload: ScRegistrySubmitPayload): Promise<ScRegistrySubmitResult> {
		const input: SyncNotarialActInput = {
			enpUserId: payload.enpUserId,
			externalActId: payload.externalActId,
			actType: payload.actType,
			title: payload.title,
			parties: payload.parties,
			executedAt: payload.executedAtIso,
			bookNo: payload.bookNo,
			pageNo: payload.pageNo,
			description: payload.description,
			sessionMode: payload.sessionMode,
			notaryFacilityNumber: payload.enp.notaryFacilityNumber,
			notaryPublicNumber: payload.enp.npn,
			rollNumber: payload.enp.rollNumber,
			documentFile: payload.pdf?.bytes,
			documentFileName: payload.pdf?.fileName,
		}

		try {
			const result = await syncNotarialActToSupremeCourt(input)
			const nrid = result.notarialRegistryID
			const nrn = result.notarialRegistryNumber

			return {
				ok: true,
				stub: result.stub,
				nrid,
				nrn,
				externalReference: nrn ? `${nrid}|${nrn}` : nrid,
				upload: result.upload,
			}
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err)
			this.log.warn(`SC registry sync error: ${msg}`)
			return { ok: false, error: msg }
		}
	}

	/** Re-run only the document upload for an act SC already registered (no duplicate record). */
	async uploadActDocument(args: {
		nrn: string
		actType: string
		pdf?: { bytes: Buffer; fileName: string } | null
	}): Promise<ScUploadOutcome> {
		try {
			const token = await getSupremeCourtAccessToken()
			return await uploadActDocumentToSupremeCourt({
				token,
				nrn: args.nrn,
				actType: args.actType,
				documentFile: args.pdf?.bytes,
				documentFileName: args.pdf?.fileName,
			})
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err)
			return { status: "failed", error: msg.slice(0, 1000) }
		}
	}
}
