import { Injectable, Logger } from "@nestjs/common"
import docusign from "docusign-esign"

import { docusignEmbeddedReturnUrl } from "@/config/env.config"

import { DocusignAuthService } from "./docusign-auth.service"

export type DocusignEnvelopeSigner = {
	email: string
	name: string
	clientUserId: string
	routingOrder: number
	role?: "notary" | "principal" | "witness"
}

function formatDocusignApiError(error: unknown, fallback: string): string {
	const err = error as {
		message?: string
		response?: {
			status?: number
			body?: { message?: string; errorCode?: string } | string
			data?: { message?: string; errorCode?: string } | string
			text?: string
		}
	}
	const body = err.response?.body ?? err.response?.data
	if (body && typeof body === "object") {
		const code = body.errorCode?.trim()
		const message = body.message?.trim()
		if (code && message) return `${fallback}: ${code} — ${message}`
		if (message) return `${fallback}: ${message}`
		if (code) return `${fallback}: ${code}`
	}
	if (typeof body === "string" && body.trim()) return `${fallback}: ${body.trim().slice(0, 240)}`
	if (err.response?.text?.trim()) return `${fallback}: ${err.response.text.trim().slice(0, 240)}`
	const msg = err.message?.trim()
	if (msg) return `${fallback}: ${msg.slice(0, 240)}`
	return fallback
}

@Injectable()
export class DocusignEsignService {
	private readonly log = new Logger(DocusignEsignService.name)

	constructor(private readonly auth: DocusignAuthService) {}

	isConfigured(): boolean {
		return this.auth.isConfigured()
	}

	/**
	 * Draft envelope for IEN live. Envelope id is stored in `quicksign_projects.doconchainProjectUuid`
	 * until that column is renamed.
	 */
	async createDraftEnvelopeFromPdf(args: {
		pdf: Buffer
		documentName: string
		signers: DocusignEnvelopeSigner[]
		emailSubject?: string
	}): Promise<{ envelopeId: string }> {
		const { apiClient, accountId } = await this.auth.getApiClient()
		const envelopesApi = new docusign.EnvelopesApi(apiClient)

		const docBase64 = args.pdf.toString("base64")
		const filename = args.documentName.toLowerCase().endsWith(".pdf")
			? args.documentName
			: `${args.documentName}.pdf`

		const document = docusign.Document.constructFromObject({
			documentBase64: docBase64,
			name: filename,
			fileExtension: "pdf",
			documentId: "1",
		})

		const signers = args.signers.map((s, index) =>
			docusign.Signer.constructFromObject({
				email: s.email,
				name: s.name,
				recipientId: String(index + 1),
				routingOrder: String(s.routingOrder),
				clientUserId: s.clientUserId,
				roleName: s.role ?? "signer",
			})
		)

		const envelopeDefinition = docusign.EnvelopeDefinition.constructFromObject({
			emailSubject: args.emailSubject ?? `Please sign: ${filename}`,
			documents: [document],
			recipients: docusign.Recipients.constructFromObject({ signers }),
			status: "created",
		})

		const result = await envelopesApi.createEnvelope(accountId, { envelopeDefinition })
		const envelopeId = result.envelopeId?.trim()
		if (!envelopeId) {
			throw new Error("DocuSign createEnvelope did not return envelopeId")
		}
		this.log.log(`DocuSign envelope created …${envelopeId.slice(-12)}`)
		return { envelopeId }
	}

	/** Replace draft recipients before sender view / send (after witnesses are added). */
	async updateDraftSigners(args: {
		envelopeId: string
		signers: DocusignEnvelopeSigner[]
	}): Promise<void> {
		const { apiClient, accountId } = await this.auth.getApiClient()
		const envelopesApi = new docusign.EnvelopesApi(apiClient)

		const existing = await envelopesApi.listRecipients(accountId, args.envelopeId)
		const existingSigners = (existing.signers ?? []).filter(
			(s: { recipientId?: string }) => Boolean(s.recipientId?.trim())
		)
		if (existingSigners.length) {
			await envelopesApi.deleteRecipients(accountId, args.envelopeId, {
				recipients: docusign.Recipients.constructFromObject({
					signers: existingSigners.map((s: { recipientId?: string }) =>
						docusign.Signer.constructFromObject({ recipientId: s.recipientId })
					),
				}),
			})
		}

		const signers = args.signers.map((s, index) =>
			docusign.Signer.constructFromObject({
				email: s.email,
				name: s.name,
				recipientId: String(index + 1),
				routingOrder: String(s.routingOrder),
				clientUserId: s.clientUserId,
				roleName: s.role ?? "signer",
			})
		)

		await envelopesApi.updateRecipients(accountId, args.envelopeId, {
			recipients: docusign.Recipients.constructFromObject({ signers }),
		})
	}

	/** Embedded sender view — ENP places signature tabs (replaces DocOnChain plot). */
	async createSenderView(args: {
		envelopeId: string
		returnUrl?: string
	}): Promise<{ url: string }> {
		const { apiClient, accountId } = await this.auth.getApiClient()
		const envelopesApi = new docusign.EnvelopesApi(apiClient)
		// SDK v10+: createSenderView takes EnvelopeViewRequest (ReturnUrlRequest was removed).
		const viewRequest = docusign.EnvelopeViewRequest.constructFromObject({
			returnUrl: args.returnUrl ?? docusignEmbeddedReturnUrl({ kind: "plot" }),
			viewAccess: "envelope",
		})
		const result = await envelopesApi.createSenderView(accountId, args.envelopeId, {
			envelopeViewRequest: viewRequest,
		})
		const url = result.url?.trim()
		if (!url) throw new Error("DocuSign createSenderView did not return a URL")
		return { url }
	}

	async createRecipientView(args: {
		envelopeId: string
		signerEmail: string
		signerName: string
		clientUserId: string
		returnUrl?: string
	}): Promise<{ url: string }> {
		const { apiClient, accountId } = await this.auth.getApiClient()
		const envelopesApi = new docusign.EnvelopesApi(apiClient)

		// DocuSign requires email + userName + clientUserId to match the envelope recipient exactly.
		// Sender View / Send can leave names that differ from QLegal display names.
		const listed = await envelopesApi.listRecipients(accountId, args.envelopeId)
		const emailNorm = args.signerEmail.trim().toLowerCase()
		const match =
			(listed.signers ?? []).find(
				(s: { clientUserId?: string }) => s.clientUserId?.trim() === args.clientUserId
			) ??
			(listed.signers ?? []).find(
				(s: { email?: string }) => (s.email ?? "").trim().toLowerCase() === emailNorm
			)

		if (!match?.email) {
			throw new Error(
				`No DocuSign recipient found for ${args.signerEmail}. Re-plot and confirm so all parties are on the envelope.`
			)
		}

		const clientUserId = match.clientUserId?.trim() || args.clientUserId
		if (!clientUserId) {
			throw new Error(
				"DocuSign recipient is missing clientUserId (required for embedded signing). Re-plot with QLegal so embedded IDs are set."
			)
		}

		const viewRequest = docusign.RecipientViewRequest.constructFromObject({
			authenticationMethod: "none",
			clientUserId,
			returnUrl: args.returnUrl ?? docusignEmbeddedReturnUrl({ kind: "sign" }),
			userName: (match.name ?? args.signerName).trim() || args.signerEmail,
			email: match.email.trim(),
		})

		const openView = async () => {
			const result = await envelopesApi.createRecipientView(accountId, args.envelopeId, {
				recipientViewRequest: viewRequest,
			})
			const url = result.url?.trim()
			if (!url) throw new Error("DocuSign createRecipientView did not return a URL")
			return { url }
		}

		try {
			return await openView()
		} catch (firstErr) {
			const firstMsg = formatDocusignApiError(firstErr, "")
			const routingBlocked =
				/routing|sequence|not.?in.?sequence|RECIPIENT_NOT_IN_SEQUENCE|USER_LACKS_PERMISSIONS/i.test(
					firstMsg
				)
			if (!routingBlocked) {
				throw new Error(formatDocusignApiError(firstErr, "Could not open DocuSign signing view"))
			}

			// Existing envelopes may still have sequential routing from the first plot.
			// Flatten to parallel so QLegal can open the current signer’s embedded view.
			try {
				const parallelSigners = (listed.signers ?? []).map(
					(
						s: {
							email?: string
							name?: string
							recipientId?: string
							clientUserId?: string
							roleName?: string
						},
						index: number
					) =>
						docusign.Signer.constructFromObject({
							email: s.email,
							name: s.name,
							recipientId: s.recipientId ?? String(index + 1),
							routingOrder: "1",
							clientUserId: s.clientUserId,
							roleName: s.roleName,
						})
				)
				await envelopesApi.updateRecipients(accountId, args.envelopeId, {
					recipients: docusign.Recipients.constructFromObject({ signers: parallelSigners }),
				})
				return await openView()
			} catch (retryErr) {
				throw new Error(
					formatDocusignApiError(
						retryErr,
						`Could not open DocuSign signing view (${firstMsg.slice(0, 160)})`
					)
				)
			}
		}
	}

	async sendEnvelope(envelopeId: string): Promise<void> {
		const { apiClient, accountId } = await this.auth.getApiClient()
		const envelopesApi = new docusign.EnvelopesApi(apiClient)
		await envelopesApi.update(accountId, envelopeId, {
			envelope: docusign.Envelope.constructFromObject({ status: "sent" }),
		})
	}

	async getEnvelopeStatus(envelopeId: string): Promise<{
		status: string
		recipients: Array<{
			email: string
			name: string | null
			status: string
			clientUserId: string | null
			signedDateTime: string | null
		}>
	}> {
		const { apiClient, accountId } = await this.auth.getApiClient()
		const envelopesApi = new docusign.EnvelopesApi(apiClient)
		const envelope = await envelopesApi.getEnvelope(accountId, envelopeId)
		const recipients = await envelopesApi.listRecipients(accountId, envelopeId)
		const signers = (recipients.signers ?? []).map(
			(s: {
				email?: string
				name?: string
				status?: string
				clientUserId?: string
				signedDateTime?: string | null
			}) => ({
				email: (s.email ?? "").trim().toLowerCase(),
				name: s.name?.trim() || null,
				status: (s.status ?? "").trim().toLowerCase(),
				clientUserId: s.clientUserId?.trim() || null,
				signedDateTime: s.signedDateTime ?? null,
			})
		)
		return {
			status: (envelope.status ?? "").trim().toLowerCase(),
			recipients: signers,
		}
	}

	async downloadCombinedPdf(envelopeId: string): Promise<Buffer> {
		const { apiClient, accountId } = await this.auth.getApiClient()
		const envelopesApi = new docusign.EnvelopesApi(apiClient)
		const pdf = await envelopesApi.getDocument(accountId, envelopeId, "combined", {})
		if (Buffer.isBuffer(pdf)) return pdf
		if (pdf instanceof Uint8Array) return Buffer.from(pdf)
		if (typeof pdf === "string") return Buffer.from(pdf, "binary")
		if (pdf && typeof pdf === "object" && "data" in (pdf as object)) {
			const data = (pdf as { data: unknown }).data
			if (Buffer.isBuffer(data)) return data
			if (data instanceof Uint8Array) return Buffer.from(data)
		}
		throw new Error("DocuSign getDocument returned an unexpected payload")
	}
}
