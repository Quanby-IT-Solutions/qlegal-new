import { Injectable, Logger } from "@nestjs/common"

import {
	checkNotaryCommissionStatus,
	defaultScAddress,
	getSupremeCourtAccessToken,
	mapRegistryActTypeToSc,
	scNormalizeId,
	submitConsolidatedNotarialAct,
	supremeCourtIsConfigured,
	uploadNotarialPdfToSupremeCourt,
	type ScAddress,
	type ScConsolidatedPayload,
} from "./supreme-court-client.js"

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
	parties: { name: string; role: string }[]
	executedAtIso: string
	bookNo?: string | null
	pageNo?: string | null
	description?: string | null
	enp: ScRegistryEnpCredentials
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

	/**
	 * Sync one notarial act to the Supreme Court eNotarization API (v1.4):
	 * Cognito token → optional commission check → POST /public-use/consolidated → optional PDF upload.
	 */
	async submitAct(payload: ScRegistrySubmitPayload): Promise<ScRegistrySubmitResult> {
		if (!this.isConfigured()) {
			const stubNrid = `NRID-STUB-${payload.externalActId.slice(0, 8).toUpperCase()}`
			const stubNrn = `NRN-STUB-${payload.externalActId.slice(0, 8).toUpperCase()}`
			return {
				ok: true,
				stub: true,
				nrid: stubNrid,
				nrn: stubNrn,
				externalReference: `${stubNrid}|${stubNrn}`,
			}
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
