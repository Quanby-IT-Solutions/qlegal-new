import { Injectable } from "@nestjs/common"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"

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
 * DocOnChain behind the vendor-neutral contract (DS-PRV-1).
 *
 * DocOnChain is the reason {@link SigningContext} exists: unlike the other two,
 * it is not account-scoped. Every call needs a JWT minted for the acting ENP's
 * email, so the adapter mints one per call from `ctx` and callers never see a
 * token. `preferGenerated: true` matches what the existing sign-link path uses —
 * a static org token cannot generate links on ENP-owned projects.
 *
 * Wraps {@link DoconchainAdapterService} without altering it.
 */
@Injectable()
export class DoconchainSigningAdapter implements DocumentSigningProvider {
	readonly id = "doconchain" as const

	readonly capabilities: SigningCapabilities = {
		updateDraftParties: true,
		/** DocOnChain returns a signature image URL per signer on project details. */
		signatureImage: true,
		perPartyReturnUrl: false,
		reportsFieldPlacement: false,
		/** The registry reads DocOnChain vault provenance directly (WN-215). */
		vaultProvenance: true,
	}

	constructor(private readonly dc: DoconchainAdapterService) {}

	isConfigured(): boolean {
		return this.dc.isConfigured()
	}

	/**
	 * Token options are not uniform across DocOnChain calls and must not be made so:
	 * link generation needs a per-ENP minted JWT (`preferGenerated`) because a static
	 * org token cannot generate links on ENP-owned projects, while reads use the
	 * plain ENP token without org fallback. Each method passes what that call site
	 * uses today, so migrating a caller cannot silently change DocOnChain behaviour.
	 */
	private token(ctx: SigningContext, options?: { preferGenerated?: boolean }): Promise<string> {
		return this.dc.getAccessToken(ctx.enpEmail, {
			allowOrgFallback: false,
			preferGenerated: options?.preferGenerated ?? false,
		})
	}

	async createDraft(): Promise<{ vendorDocumentId: string }> {
		// Deliberately unimplemented. Creating a DocOnChain project is not a thin
		// wrapper: it needs the notarial stamp JSON, the upload-validation preflight,
		// a document password and an is_api_integration retry loop, all of which live
		// in DoconchainProjectProvisionService today. Routing creation through this
		// adapter is DS-PRV-2's job, once SEAL-1 has made stamping provider-neutral.
		// Throwing beats a wrapper that silently drops the stamp — which is F-06.
		throw new Error(
			"DoconchainSigningAdapter.createDraft is not wired yet — project creation still runs " +
				"through DoconchainProjectProvisionService (DS-PRV-2)."
		)
	}

	async updateDraftParties(args: {
		ctx: SigningContext
		vendorDocumentId: string
		parties: SigningPartyInput[]
	}): Promise<void> {
		assertSigningCapability(this, "updateDraftParties")
		const token = await this.token(args.ctx, { preferGenerated: true })
		for (const party of args.parties) {
			const [firstName, ...rest] = party.name.trim().split(/\s+/)
			await this.dc.addSigner({
				token,
				projectUuid: args.vendorDocumentId,
				email: party.email,
				firstName: firstName || party.email,
				lastName: rest.join(" "),
				// QLegal enforces turn order itself; DocOnChain keeps one group.
				sequence: 1,
				signerType: party.role === "notary" ? "ME" : "GUEST",
				signerRole: "Signer",
			})
		}
	}

	async openAuthoringView(args: {
		ctx: SigningContext
		vendorDocumentId: string
	}): Promise<{ url: string }> {
		const token = await this.token(args.ctx, { preferGenerated: true })
		const url = await this.dc.getEditDraftProjectLink({
			token,
			projectUuid: args.vendorDocumentId,
		})
		return { url }
	}

	async openSigningView(args: {
		ctx: SigningContext
		vendorDocumentId: string
		party: { email: string }
	}): Promise<{ url: string }> {
		const token = await this.token(args.ctx, { preferGenerated: true })
		const url = await this.dc.getSignLink({
			token,
			projectUuid: args.vendorDocumentId,
			email: args.party.email,
		})
		return { url }
	}

	async send(): Promise<void> {
		// DocOnChain has no explicit send step — a project becomes signable once
		// signers are attached. A no-op here is the honest mapping, not a gap.
	}

	async getState(args: {
		ctx: SigningContext
		vendorDocumentId: string
	}): Promise<SigningDocumentState> {
		const token = await this.token(args.ctx)
		const details = await this.dc.getProjectDetails({
			token,
			projectUuid: args.vendorDocumentId,
		})
		// DocOnChain returns null when the project cannot be read. Report that as an
		// explicit unknown state rather than inventing an empty completed document.
		if (!details) return { status: "unknown", parties: [], fieldsPlaced: null }
		return {
			status: normalizeDocumentStatus(details.projectStatus),
			parties: details.signers.map(s => ({
				email: s.email.trim().toLowerCase(),
				name: [s.firstName, s.lastName].filter(Boolean).join(" ").trim() || null,
				status: normalizePartyStatus(s.status, s.signedAt),
				qlegalUserId: null,
				vendorPartyId: null,
				completedAt: s.signedAt?.toISOString() ?? null,
			})),
			fieldsPlaced: null,
		}
	}

	async fetchSignatureImage(args: {
		ctx: SigningContext
		vendorDocumentId: string
		party: { email?: string | null }
	}): Promise<string | null> {
		assertSigningCapability(this, "signatureImage")
		const token = await this.token(args.ctx)
		// bypassCache: a signature applied moments ago must not be read through the
		// short-lived project cache, which is what the ENB path does today.
		const details = await this.dc.getProjectDetails({
			token,
			projectUuid: args.vendorDocumentId,
			bypassCache: true,
		})
		if (!details) return null
		const email = args.party.email?.trim().toLowerCase() ?? null
		const match = details.signers.find(s => s.email.trim().toLowerCase() === email)
		const signatureUrl = match?.signatureUrl?.trim()
		if (!signatureUrl?.startsWith("http")) return null
		// DocOnChain hands back an S3 URL; the interface promises a data URL, as
		// DocuSign already returns. Converting here keeps callers provider-neutral.
		return this.dc.fetchSignatureImageAsDataUrl(signatureUrl)
	}

	async downloadCompletedPdf(): Promise<Buffer> {
		// The completed PDF comes from the DocOnChain vault via
		// NotarizedPdfArchiveService, which owns decryption and the seal checks.
		// DS-PRV-2 decides whether that moves behind this method.
		throw new Error(
			"DoconchainSigningAdapter.downloadCompletedPdf is not wired yet — the vault fetch still " +
				"runs through NotarizedPdfArchiveService (DS-PRV-2)."
		)
	}
}

function normalizeDocumentStatus(raw: string | null): SigningDocumentStatus {
	const s = (raw ?? "").trim().toUpperCase().replace(/\s+/g, "_")
	if (!s) return "unknown"
	if (s.includes("DRAFT")) return "draft"
	if (s.includes("COMPLETE")) return "completed"
	if (s.includes("CANCEL") || s.includes("VOID")) return "voided"
	if (s.includes("DECLINE") || s.includes("REJECT")) return "declined"
	if (s.includes("PROGRESS") || s.includes("PENDING") || s.includes("SENT")) return "sent"
	return "unknown"
}

function normalizePartyStatus(raw: string, signedAt: Date | null): SigningPartyStatus {
	if (signedAt) return "completed"
	const s = (raw ?? "").trim().toUpperCase()
	if (!s) return "unknown"
	if (s.includes("SIGNED") || s.includes("COMPLETE")) return "completed"
	if (s.includes("DECLINE") || s.includes("REJECT")) return "declined"
	if (s.includes("SENT") || s.includes("PENDING")) return "sent"
	return "pending"
}
