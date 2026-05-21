import { Injectable, Logger } from "@nestjs/common"

import { supremeCourtIsConfigured } from "./supreme-court-client.js"
import {
	syncNotarialActToSupremeCourt,
	type SyncNotarialActInput,
	type SyncNotarialActParty,
} from "./sync-notarial-act.js"
import type { ScAddress } from "./supreme-court-client.js"

export interface ScRegistryEnpCredentials {
	npn: string
	rollNumber: string
	notaryFacilityNumber: string
	address: ScAddress
}

export interface ScRegistrySubmitPayload {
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
			address: payload.enp.address,
			documentFile: payload.pdf?.bytes,
			documentFileName: payload.pdf?.fileName,
		}

		try {
			const token = await getSupremeCourtAccessToken()
			const npn = scNormalizeId(payload.enp.npn, "NPN-")
			const rn = scNormalizeId(payload.enp.rollNumber, "RN-")
			const nfn = scNormalizeId(payload.enp.notaryFacilityNumber, "NFN-")

			if (!npn || !rn) {
				return {
					ok: false,
					error:
						"ENP profile must include roll number and notary public number (commission no.) before SC sync.",
				}
			}

			const commission = await checkNotaryCommissionStatus({ token, npn, rn })
			if (!commission.active) {
				return {
					ok: false,
					error: `Supreme Court reports commission status: ${commission.status || "Inactive"}.`,
				}
			}

			const executedDate = payload.executedAtIso.slice(0, 10)
			const today = new Date().toISOString().slice(0, 10)
			const pageNum = Number.parseInt(payload.pageNo ?? "1", 10)
			const bookNum = Number.parseInt(payload.bookNo ?? "1", 10)

			const principals = payload.parties.filter(
				p => !/\bwitness\b/i.test(p.role) && !/\bnotary\b/i.test(p.role)
			)
			const witnesses = payload.parties.filter(p => /\bwitness\b/i.test(p.role))

			const listOfPrincipals =
				principals.length > 0
					? principals.map(p => ({
							principalName: p.name,
							principalAddress: payload.enp.address,
						}))
					: [
							{
								principalName: "Principal",
								principalAddress: payload.enp.address,
							},
						]

			const listOfWitness = witnesses.map(w => ({
				witnessName: w.name,
				witnessAddress: payload.enp.address,
			}))

			const consolidated: ScConsolidatedPayload = {
				notaryFacilityNumber: nfn,
				notaryPublicNumber: npn,
				rollNumber: rn,
				metaData: {
					dateNotarized: executedDate,
					notarialActType: mapRegistryActTypeToSc(payload.actType),
					notarialPageNumber: Number.isFinite(pageNum) && pageNum > 0 ? pageNum : 1,
					notarialBookNumber: Number.isFinite(bookNum) && bookNum > 0 ? bookNum : 1,
					description: payload.title,
					modeOfNotarization: "Remote Online",
					remarks: payload.description?.trim() || payload.title,
					dateUpdated: today,
				},
				listOfPrincipals,
				listOfWitness,
			}

			const { nrid, nrn } = await submitConsolidatedNotarialAct(consolidated, token)

			if (payload.pdf?.bytes?.length) {
				try {
					await uploadNotarialPdfToSupremeCourt({
						token,
						nrid,
						pdfBytes: payload.pdf.bytes,
						fileName: payload.pdf.fileName,
					})
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.warn(`SC PDF upload failed for ${nrid} (metadata saved): ${msg.slice(0, 240)}`)
				}
			}

			this.log.log(
				JSON.stringify({
					event: "sc_registry_sync_ok",
					externalActId: payload.externalActId,
					nrid,
					nrn,
				})
			)

			return {
				ok: true,
				stub: result.stub,
				nrid,
				nrn,
				externalReference: nrn ? `${nrid}|${nrn}` : nrid,
			}
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err)
			this.log.warn(`SC registry sync error: ${msg}`)
			return { ok: false, error: msg }
		}
	}
}
