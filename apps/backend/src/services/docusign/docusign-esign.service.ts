import { Injectable, Logger } from "@nestjs/common"
import { describeUnusableDocusignEnvelopeId } from "./lib/docusign-envelope-id.js"
import docusign from "docusign-esign"

import { docusignEmbeddedReturnUrl, env } from "@/config/env.config"

import { assertDocusignEnvelopeDocumentSize } from "./lib/assert-envelope-document-size"

export { isDocusignEnvelopeAlreadySent } from "./lib/envelope-status"
import { toImageDataUrl } from "@/common/media/image-data-url"
import { buildDocusignEventNotification } from "./lib/event-notification"
import {
	planRecipientUpdate,
	stripTabIdentifiers,
	type ExistingRecipient,
} from "./lib/plan-recipient-update"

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
		/**
		 * The document's size before the notarial certificate was burned in.
		 *
		 * Carried only so an over-limit refusal can say whether our own stamping pushed it
		 * over — `render-notarial-stamp.ts:157` saves with `useObjectStreams: false` to keep
		 * the seal marker readable, which grows the file. Telling someone to compress a
		 * document that was under the limit when they uploaded it would be blaming them for
		 * our own overhead.
		 */
		sourceBytes?: number
	}): Promise<{ envelopeId: string }> {
		const { apiClient, accountId } = await this.auth.getApiClient()
		const envelopesApi = new docusign.EnvelopesApi(apiClient)

		assertDocusignEnvelopeDocumentSize(args.pdf, args.sourceBytes)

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
			// DS-HOOK-1: without this DocuSign tells us nothing and signature state only
			// advances when someone polls. Attached per envelope rather than configured
			// account-wide so envelopes that are not ours never reach our endpoint.
			...(buildDocusignEventNotification()
				? { eventNotification: buildDocusignEventNotification() }
				: {}),
		})

		// **Say what was sent and how long it took** — the failure this replaces was
		// `timeout of 60000ms exceeded` and nothing else: no document, no size, no elapsed
		// time, so "DocuSign is slow" and "this PDF is too big to upload in a minute" were
		// indistinguishable. The envelope carries the PDF base64-encoded inline, which is
		// ~33% larger than the file on disk, and that inflated number is the one that has
		// to cross the wire inside the budget.
		const startedAt = Date.now()
		let result
		try {
			result = await envelopesApi.createEnvelope(accountId, { envelopeDefinition })
		} catch (e) {
			const elapsedMs = Date.now() - startedAt
			this.log.error(
				`DocuSign createEnvelope failed after ${elapsedMs}ms — ` +
					`pdf=${args.pdf.length}B base64=${docBase64.length}B ` +
					`budget=${env.DOCUSIGN_TIMEOUT_MS}ms signers=${args.signers.length}`
			)
			throw e
		}
		const envelopeId = result.envelopeId?.trim()
		if (!envelopeId) {
			throw new Error("DocuSign createEnvelope did not return envelopeId")
		}
		this.log.log(`DocuSign envelope created …${envelopeId.slice(-12)}`)
		return { envelopeId }
	}

	/**
	 * Bring draft recipients in line with QLegal's signer list.
	 *
	 * Tabs belong to recipients in DocuSign, so deleting a recipient deletes the
	 * fields the ENP placed on them. This used to delete and recreate everyone
	 * unconditionally, which silently erased a completed plot whenever the ENP came
	 * back to QLegal without pressing Send inside Sender View. Now the recipient set
	 * is only rebuilt when it actually changed, and any placed fields are carried
	 * across that rebuild.
	 */
	async updateDraftSigners(args: {
		envelopeId: string
		signers: DocusignEnvelopeSigner[]
	}): Promise<void> {
		const { apiClient, accountId } = await this.auth.getApiClient()
		const envelopesApi = new docusign.EnvelopesApi(apiClient)

		// includeTabs so a rebuild can put the ENP's fields back.
		const existing = await envelopesApi.listRecipients(accountId, args.envelopeId, {
			includeTabs: "true",
		})
		const existingSigners = (existing.signers ?? []) as ExistingRecipient[]

		const plan = planRecipientUpdate(existingSigners, args.signers)
		if (plan.action === "keep") {
			this.log.debug(
				`DocuSign recipients untouched on …${args.envelopeId.slice(-12)}: ${plan.reason}`
			)
			return
		}

		const withIds = existingSigners.filter(s => Boolean(s.recipientId?.trim()))
		if (withIds.length) {
			await envelopesApi.deleteRecipients(accountId, args.envelopeId, {
				recipients: docusign.Recipients.constructFromObject({
					signers: withIds.map(s =>
						docusign.Signer.constructFromObject({ recipientId: s.recipientId })
					),
				}),
			})
		}

		let carried = 0
		const signers = args.signers.map((s, index) => {
			const tabs = plan.tabsByEmail.get(s.email.trim().toLowerCase())
			if (tabs) carried++
			return docusign.Signer.constructFromObject({
				email: s.email,
				name: s.name,
				recipientId: String(index + 1),
				routingOrder: String(s.routingOrder),
				clientUserId: s.clientUserId,
				roleName: s.role ?? "signer",
				// Re-attach without the vendor ids, which belong to the deleted recipients.
				...(tabs ? { tabs: stripTabIdentifiers(tabs) } : {}),
			})
		})

		await envelopesApi.updateRecipients(accountId, args.envelopeId, {
			recipients: docusign.Recipients.constructFromObject({ signers }),
		})
		if (carried) {
			this.log.debug(
				`DocuSign recipients rebuilt on …${args.envelopeId.slice(-12)}; carried placed fields for ${carried} signer(s)`
			)
		}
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
			recipientId: string | null
			email: string
			name: string | null
			status: string
			clientUserId: string | null
			signedDateTime: string | null
		}>
	}> {
		// The signer-facing read, so it names the vendor that owns the document rather than
		// letting DocuSign answer with its own error about a malformed GUID.
		const unusable = describeUnusableDocusignEnvelopeId(envelopeId)
		if (unusable) throw new Error(unusable)

		const { apiClient, accountId } = await this.auth.getApiClient()
		const envelopesApi = new docusign.EnvelopesApi(apiClient)
		const envelope = await envelopesApi.getEnvelope(accountId, envelopeId)
		const recipients = await envelopesApi.listRecipients(accountId, envelopeId)
		const signers = (recipients.signers ?? []).map(
			(s: {
				recipientId?: string
				email?: string
				name?: string
				status?: string
				clientUserId?: string
				signedDateTime?: string | null
			}) => ({
				recipientId: s.recipientId?.trim() || null,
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

	/**
	 * Pull the ink signature image a recipient applied on an envelope (for ENB storage).
	 * Mirrors DocOnChain `signatureUrl` → data URL for principals/witnesses.
	 */
	async getRecipientSignatureImageAsDataUrl(args: {
		envelopeId: string
		/** Prefer matching by QLegal user id (DocuSign clientUserId). */
		clientUserId?: string | null
		email?: string | null
		recipientId?: string | null
	}): Promise<string | null> {
		const { apiClient, accountId } = await this.auth.getApiClient()
		const envelopesApi = new docusign.EnvelopesApi(apiClient)

		let recipientId = args.recipientId?.trim() || null
		if (!recipientId) {
			const status = await this.getEnvelopeStatus(args.envelopeId)
			const emailNorm = args.email?.trim().toLowerCase() || null
			const clientUserId = args.clientUserId?.trim() || null
			const match = status.recipients.find(
				r =>
					(clientUserId && r.clientUserId === clientUserId) ||
					(emailNorm && r.email === emailNorm) ||
					(clientUserId && r.clientUserId?.toLowerCase() === emailNorm)
			)
			recipientId = match?.recipientId ?? null
		}
		if (!recipientId) return null

		// Fetched directly rather than through the SDK: the SDK hands binary bodies
		// back as UTF-8-decoded strings, which turns every non-ASCII byte into U+FFFD
		// and cannot be undone. A real capture came through 95.6% 0xFD — a valid
		// GIF header followed by noise, which the notarial book then rendered as a
		// black box. See common/media/image-data-url.ts.
		const { accessToken, basePath, accountId: restAccountId } = await this.auth.getRestContext()

		const tryFetch = async (includeChrome: boolean): Promise<Buffer | null> => {
			const url =
				`${basePath}/v2.1/accounts/${encodeURIComponent(restAccountId)}` +
				`/envelopes/${encodeURIComponent(args.envelopeId)}` +
				`/recipients/${encodeURIComponent(recipientId!)}/signature_image` +
				`?include_chrome=${includeChrome ? "true" : "false"}`
			try {
				const res = await fetch(url, {
					headers: { Authorization: `Bearer ${accessToken}`, Accept: "image/*" },
				})
				if (!res.ok) {
					this.log.debug(
						`DocuSign signature image envelope=…${args.envelopeId.slice(-12)} recipient=${recipientId} chrome=${includeChrome}: HTTP ${res.status}`
					)
					return null
				}
				return Buffer.from(await res.arrayBuffer())
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.debug(
					`DocuSign signature image envelope=…${args.envelopeId.slice(-12)} recipient=${recipientId} chrome=${includeChrome}: ${msg.slice(0, 160)}`
				)
				return null
			}
		}

		const buf = (await tryFetch(false)) ?? (await tryFetch(true))
		// Labels the bytes with what they actually are — DocuSign returns GIF here,
		// not PNG — and refuses anything unidentifiable rather than storing a broken
		// image in the notarial book.
		const dataUrl = toImageDataUrl(buf)
		if (!dataUrl && buf?.length) {
			this.log.warn(
				`DocuSign signature image envelope=…${args.envelopeId.slice(-12)} recipient=${recipientId} was not a usable image (${buf.length} bytes); not recorded`
			)
		}
		return dataUrl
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
