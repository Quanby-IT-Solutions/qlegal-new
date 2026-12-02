import { PDFDocument } from "pdf-lib"

import {
	NOTARIAL_INSTRUMENT_INFO,
	type CertificateClauseKey,
	type NotarialLayoutKey,
} from "@repo/qsign-contracts/jurat-layout"
import {
	NotarialRenderInputSchema,
	type NotarialRenderAct,
	type NotarialRenderInput,
} from "@repo/qsign-contracts/notarial-render"

import {
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	certificateLayout,
	certificateLayoutVersionForClause,
} from "./certificate-layout.js"
import { certificateNotaryPrefill } from "./certificate-prefill.js"
import { assertNotaryTextFitsV11 } from "./certificate-v11-render.js"
import {
	certificateNotarialRegistryId,
	edstDetailLines,
	signerIdentityText,
} from "./certificate-values.js"
import { NotarialRenderError } from "./errors.js"
import {
	formatCalendarDate,
	formatManilaSignedStamp,
	formatManilaSwornDate,
} from "./format-dates.js"
import { composeCertificateTemplate } from "./render-certificate-template.js"
import { embedSeal, type JuratSnapshot } from "./render-jurat.js"
import { EDST_STATUS_LABELS } from "./render-model.js"
import { assertRuleISealText } from "./rule-i-seal.js"

/**
 * Parse a host's render input. Failure is a {@link NotarialRenderError} and
 * happens before any PDF bytes are allocated.
 */
export function parseNotarialRenderInput(raw: unknown): NotarialRenderInput {
	const parsed = NotarialRenderInputSchema.safeParse(raw)
	if (!parsed.success) {
		throw new NotarialRenderError(parsed.error.issues.map(issue => issue.message).join("; "))
	}
	return parsed.data
}

/** Clause key the current Qsign templates use for a host act. */
export function clauseKeyForAct(act: NotarialRenderAct): CertificateClauseKey {
	switch (act) {
		case "ACKNOWLEDGMENT":
			return "ACKNOWLEDGMENT"
		case "OATH":
			return "OATH_AFFIRMATION"
		case "SIGNATURE_WITNESSING":
			return "SIGNATURE_WITNESSING"
		case "COPY_CERTIFICATION":
			return "COPY_CERTIFICATION"
		default:
			return "JURAT"
	}
}

/**
 * Clause key for a whole render input: the instrument's own clause when the
 * host names one and the act is the instrument's (QLegal host patch, e.g. a
 * Contract Affecting Land acknowledgment), otherwise {@link clauseKeyForAct}.
 */
export function clauseKeyForRenderInput(
	input: Pick<NotarialRenderInput, "actType" | "instrument">
): CertificateClauseKey {
	const instrument = input.instrument ? NOTARIAL_INSTRUMENT_INFO[input.instrument] : null
	if (instrument && clauseKeyForAct(input.actType) === instrument.act) return instrument.clause
	return clauseKeyForAct(input.actType)
}

/** The `NOTARIAL_LAYOUTS` key a render input's certificate is composed as. */
export function notarialLayoutForRenderInput(
	input: Pick<NotarialRenderInput, "actType" | "instrument">
): NotarialLayoutKey | null {
	const instrument = input.instrument ? NOTARIAL_INSTRUMENT_INFO[input.instrument] : null
	if (instrument && clauseKeyForRenderInput(input) === instrument.clause) return instrument.layout
	return null
}

/** Host wording for this act, or undefined so the current template is used. */
export function clauseOverrideFor(input: NotarialRenderInput): string | undefined {
	switch (input.actType) {
		case "JURAT":
			return input.clauseText?.jurat
		case "ACKNOWLEDGMENT":
			return input.clauseText?.acknowledgment
		case "OATH":
			return input.clauseText?.oath
		case "SIGNATURE_WITNESSING":
			return input.clauseText?.signatureWitnessing
		case "COPY_CERTIFICATION":
			return input.clauseText?.copyCertification
	}
}

/** Printed register entry. A host `display` wins; otherwise Qsign's spelling. */
export function enbEntryFor(input: NotarialRenderInput): string {
	return (
		input.enb.display ??
		`${input.enb.docNo} - ${input.enb.pageNo} - ${input.enb.book} - ${input.enb.series}`
	)
}

/**
 * The drawing snapshot for one validated host input.
 *
 * Qsign's notarize path uses this after its adapter, so the bytes stay the
 * ones the existing renderers already draw.
 */
export function juratSnapshotFromNotarialRenderInput(input: NotarialRenderInput): JuratSnapshot {
	const month = Number(input.enb.book)
	const seriesYear = Number(input.enb.series)
	return {
		notary: {
			name: input.enp.fullName,
			rollNumber: input.enp.rollNumber,
			commissionNumber: input.enp.commissionNumber,
			commissionValidUntil: input.enp.commissionValidUntil,
			ptrNumber: input.enp.ptrNumber,
			ptrDate: input.enp.ptrDate,
			ptrPlace: input.enp.ptrPlace,
			ibpNumber: input.enp.ibpNumber,
			ibpDate: input.enp.ibpDate,
			ibpChapter: input.enp.ibpChapter,
			enpEmail: input.enp.email,
			businessAddress: input.enp.businessAddress,
			mcleComplianceNumber: input.enp.mcleComplianceNumber,
			mcleComplianceDate: input.enp.mcleComplianceDate,
			ulasCompliance: input.enp.ulasCompliance ?? null,
			defaultMode: input.mode,
			sealImagePath: null,
			signatureDataUrl: input.enp.signatureImage ?? null,
		},
		signers: input.affiants.map(affiant => ({
			name: affiant.fullName,
			idType: affiant.competentEvidence.idType,
			idNumber: affiant.competentEvidence.idNumber,
			idIssuedOn: affiant.competentEvidence.issuedOn,
			idIssuedPlace: affiant.competentEvidence.issuedPlace,
		})),
		notarizedAt: input.notarizedAt,
		ipLocation: input.ipLocation ?? null,
		mode: input.mode,
		edstStatus: input.edst.status,
		edstReference: input.edst.reference ?? null,
		edstAmount: input.edst.amount ?? null,
		edstPaidAt: input.edst.paidAt ?? null,
		edstDsCode: input.edst.dsCode ?? null,
		edstDocType: input.edst.docType ?? null,
		edstStamps: input.edst.stamps ?? null,
		enb: {
			docNo: input.enb.docNo,
			pageNo: input.enb.pageNo,
			month: Number.isInteger(month) ? month : 0,
			seriesYear: Number.isInteger(seriesYear) ? seriesYear : 0,
		},
		verifyUrl: input.verifyUrl,
		sealImage: input.sealImage,
		...(certificateNotarialRegistryId(input.notarialRegistryId)
			? { notarialRegistryId: certificateNotarialRegistryId(input.notarialRegistryId) }
			: {}),
		// QLegal host patch (T-015b): custom wording reaches the resolve. CTC keeps its existing
		// behaviour (its wording is redrawn from the template) until that path is signed off.
		...(input.actType !== "COPY_CERTIFICATION" && clauseOverrideFor(input)
			? { clauseOverride: clauseOverrideFor(input) }
			: {}),
	}
}

/**
 * Render one notarial certificate from a host's own values.
 *
 * Clause text the host omits is Qsign's current template for that act. Clause
 * text the host supplies replaces that template.
 */
export async function renderNotarialCertificate(
	raw: unknown,
	options?: { layoutVersion?: number }
): Promise<Uint8Array> {
	const input = parseNotarialRenderInput(raw)
	const override = clauseOverrideFor(input)
	const clause = clauseKeyForRenderInput(input)
	// New host renders use the Rule I seal. Omitted clause text still follows
	// the current template: a jurat keeps v6's sentence, every other act keeps
	// v8's sections. The version number is what makes v1–v9 re-renderable.
	// A document whose notary field was placed on v9 passes that version so
	// the seal lands in the slot the field already occupies.
	const layout = certificateLayout(
		options?.layoutVersion ?? certificateLayoutVersionForClause(clause),
		input.affiants.length,
		clause
	)
	// Before any PDF exists. A name that does not fit must not leave a partial
	// file. v11 has no Rule I box; its compact card has its own fit check with
	// the same refusal (certificate-v11-render.ts).
	if (layout.version === CERTIFICATE_REFERENCE_LAYOUT_VERSION) {
		assertNotaryTextFitsV11(
			{ fullName: input.enp.fullName, rollNumber: input.enp.rollNumber },
			layout
		)
	} else {
		assertRuleISealText({ fullName: input.enp.fullName, rollNumber: input.enp.rollNumber })
	}

	const pdf = await PDFDocument.create()
	const seal = await embedSeal(pdf, input.sealImage)
	const details = edstDetailLines({
		status: input.edst.status,
		amount: input.edst.amount,
		reference: input.edst.reference,
		paidAt: input.edst.paidAt,
		dsCode: input.edst.dsCode,
		docType: input.edst.docType,
		stamps: input.edst.stamps,
	})
	await composeCertificateTemplate(pdf, layout, {
		notary: certificateNotaryPrefill({
			name: input.enp.fullName,
			profile: {
				rollNumber: input.enp.rollNumber,
				commissionNumber: input.enp.commissionNumber,
				commissionValidUntil: input.enp.commissionValidUntil,
				ptrNumber: input.enp.ptrNumber,
				ptrDate: input.enp.ptrDate,
				ptrPlace: input.enp.ptrPlace,
				ibpNumber: input.enp.ibpNumber,
				ibpDate: input.enp.ibpDate,
				ibpChapter: input.enp.ibpChapter,
				enpEmail: input.enp.email,
				businessAddress: input.enp.businessAddress,
				mcleComplianceNumber: input.enp.mcleComplianceNumber,
				mcleComplianceDate: input.enp.mcleComplianceDate,
				ulasCompliance: input.enp.ulasCompliance ?? null,
				defaultMode: input.mode,
				sealImagePath: null,
			},
		}),
		seal,
		verifyBaseUrl: input.qrPayload,
		signers: input.affiants.map(affiant => affiant.fullName),
		signerDetails: input.affiants.map(affiant => {
			const evidence = affiant.competentEvidence
			const idType = evidence.idType.trim()
			const idNumber = evidence.idNumber.trim()
			const issuedOn = evidence.issuedOn.trim()
			const issuedPlace = evidence.issuedPlace.trim()
			return {
				name: affiant.fullName,
				identity: signerIdentityText(idType, idNumber, layout.version),
				issuance: [issuedOn ? formatCalendarDate(issuedOn) : "", issuedPlace]
					.filter(Boolean)
					.join(" | "),
			}
		}),
		edstLabel: EDST_STATUS_LABELS[input.edst.status],
		edstReference: input.edst.reference?.trim() ? input.edst.reference.trim() : null,
		edstDetails: details,
		enbEntry: enbEntryFor(input),
		...(input.notarialRegistryId ? { notarialRegistryId: input.notarialRegistryId } : {}),
		// The clause blank and the "Digitally signed on" line. Manila civil
		// date, the same helpers the rest of the certificate uses. An empty
		// string leaves "this ________" and a blank signature line.
		swornDate: formatManilaSwornDate(input.notarizedAt),
		clauseFacts: {
			totalPages: pdf.getPageCount() + layout.pageCount,
			parcels: input.parcelCount ?? 1,
			// One affiant prints the singular clause ("the person named below").
			signerCount: input.affiants.length,
			...(input.pagesInWords ? { pagesInWords: input.pagesInWords } : {}),
			...(input.parcelsInWords ? { parcelsInWords: input.parcelsInWords } : {}),
		},
		signedStamp: `Digitally signed on ${formatManilaSignedStamp(input.notarizedAt)}`,
		ipLocation: input.ipLocation?.trim()
			? `IP Geolocation: ${input.ipLocation.trim()}`
			: "IP Geolocation: Not available",
		...(override ? { clauseOverride: override } : {}),
	})
	return pdf.save()
}
