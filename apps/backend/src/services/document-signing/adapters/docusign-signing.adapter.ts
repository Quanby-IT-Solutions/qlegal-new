import { Injectable } from "@nestjs/common"

import {
	DocusignEsignService,
	type DocusignEnvelopeSigner,
} from "@/services/docusign/docusign-esign.service"

import {
	assertSigningCapability,
	type DocumentSigningProvider,
	type SigningCapabilities,
	type SigningContext,
	type SigningDocumentState,
	type SigningDocumentStatus,
	type SigningPartyInput,
	type SigningPartyStatus,
} from "../document-signing.types"

/**
 * DocuSign behind the vendor-neutral contract (DS-PRV-1).
 *
 * Wraps {@link DocusignEsignService} without altering it — this ticket changes no
 * behaviour, and keeping the vendor services untouched is what keeps rollback
 * trivial. Translation of names and shapes happens here and nowhere else.
 */
@Injectable()
export class DocusignSigningAdapter implements DocumentSigningProvider {
	readonly id = "docusign" as const

	readonly capabilities: SigningCapabilities = {
		updateDraftParties: true,
		signatureImage: true,
		/** DocuSign takes the return URL when the view is opened, per party. */
		perPartyReturnUrl: true,
		/** No equivalent of Adobe's `hasFormFieldData`. */
		reportsFieldPlacement: false,
		/** DocuSign has no vault; the registry reads its state through getState(). */
		vaultProvenance: false,
	}

	constructor(private readonly docusign: DocusignEsignService) {}

	isConfigured(): boolean {
		return this.docusign.isConfigured()
	}

	private toEnvelopeSigners(parties: SigningPartyInput[]): DocusignEnvelopeSigner[] {
		return parties.map(p => ({
			email: p.email,
			name: p.name,
			clientUserId: p.qlegalUserId,
			routingOrder: p.order,
			role: p.role,
		}))
	}

	async createDraft(args: {
		ctx: SigningContext
		pdf: Buffer
		documentName: string
		parties: SigningPartyInput[]
		emailSubject?: string
		signReturnUrl?: string
		documentPassword?: string
	}): Promise<{ vendorDocumentId: string }> {
		// `signReturnUrl` is accepted for Adobe's benefit; DocuSign binds the return
		// URL per view instead, so it is not used here. `documentPassword` is not
		// applied either — that mismatch is F-08, owned by DS-SEAL-3, and this
		// adapter must not quietly change today's behaviour.
		const { envelopeId } = await this.docusign.createDraftEnvelopeFromPdf({
			pdf: args.pdf,
			documentName: args.documentName,
			emailSubject: args.emailSubject,
			signers: this.toEnvelopeSigners(args.parties),
		})
		return { vendorDocumentId: envelopeId }
	}

	async updateDraftParties(args: {
		ctx: SigningContext
		vendorDocumentId: string
		parties: SigningPartyInput[]
	}): Promise<void> {
		assertSigningCapability(this, "updateDraftParties")
		await this.docusign.updateDraftSigners({
			envelopeId: args.vendorDocumentId,
			signers: this.toEnvelopeSigners(args.parties),
		})
	}

	async openAuthoringView(args: {
		ctx: SigningContext
		vendorDocumentId: string
		returnUrl?: string
	}): Promise<{ url: string }> {
		return this.docusign.createSenderView({
			envelopeId: args.vendorDocumentId,
			returnUrl: args.returnUrl,
		})
	}

	async openSigningView(args: {
		ctx: SigningContext
		vendorDocumentId: string
		party: { email: string; name?: string | null; qlegalUserId?: string | null }
		returnUrl?: string
	}): Promise<{ url: string }> {
		return this.docusign.createRecipientView({
			envelopeId: args.vendorDocumentId,
			signerEmail: args.party.email,
			signerName: args.party.name?.trim() || args.party.email,
			clientUserId: args.party.qlegalUserId?.trim() ?? "",
			returnUrl: args.returnUrl,
		})
	}

	async send(args: { ctx: SigningContext; vendorDocumentId: string }): Promise<void> {
		await this.docusign.sendEnvelope(args.vendorDocumentId)
	}

	async getState(args: {
		ctx: SigningContext
		vendorDocumentId: string
	}): Promise<SigningDocumentState> {
		const status = await this.docusign.getEnvelopeStatus(args.vendorDocumentId)
		return {
			status: normalizeDocumentStatus(status.status),
			parties: status.recipients.map(r => ({
				email: r.email,
				name: r.name,
				status: normalizePartyStatus(r.status),
				qlegalUserId: r.clientUserId,
				vendorPartyId: r.recipientId,
				completedAt: r.signedDateTime,
			})),
			fieldsPlaced: null,
		}
	}

	async fetchSignatureImage(args: {
		ctx: SigningContext
		vendorDocumentId: string
		party: { email?: string | null; qlegalUserId?: string | null; vendorPartyId?: string | null }
	}): Promise<string | null> {
		assertSigningCapability(this, "signatureImage")
		return this.docusign.getRecipientSignatureImageAsDataUrl({
			envelopeId: args.vendorDocumentId,
			clientUserId: args.party.qlegalUserId ?? null,
			email: args.party.email ?? null,
			recipientId: args.party.vendorPartyId ?? null,
		})
	}

	async downloadCompletedPdf(args: {
		ctx: SigningContext
		vendorDocumentId: string
	}): Promise<Buffer> {
		return this.docusign.downloadCombinedPdf(args.vendorDocumentId)
	}
}

function normalizeDocumentStatus(raw: string): SigningDocumentStatus {
	switch (raw.trim().toLowerCase()) {
		case "created":
			return "draft"
		case "sent":
		case "delivered":
			return "sent"
		case "completed":
		case "signed":
			return "completed"
		case "voided":
			return "voided"
		case "declined":
			return "declined"
		default:
			return "unknown"
	}
}

function normalizePartyStatus(raw: string): SigningPartyStatus {
	switch (raw.trim().toLowerCase()) {
		case "created":
			return "pending"
		case "sent":
		case "delivered":
			return "sent"
		case "completed":
		case "signed":
			return "completed"
		case "declined":
			return "declined"
		default:
			return "unknown"
	}
}
