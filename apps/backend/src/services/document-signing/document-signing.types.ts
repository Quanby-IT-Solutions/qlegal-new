/**
 * The vendor-neutral document-signing contract (DS-PRV-1 / F-16, F-17).
 *
 * Vendor selection was a boolean per vendor evaluated at 36 call sites across six
 * services. A third vendor multiplies that branching rather than extending it, so
 * this interface is what a call site depends on instead.
 *
 * The vocabulary here deliberately favours no vendor. It was checked against all
 * three implementations, because an interface written from DocuSign alone is
 * DocuSign-shaped and Adobe cannot implement it. The four divergences that
 * actually drove the design:
 *
 * | Concern            | DocuSign              | Adobe Sign             | DocOnChain          |
 * |--------------------|-----------------------|------------------------|---------------------|
 * | return URL bound   | per view-open         | **at creation only**   | per link            |
 * | party identity     | recipientId + clientUserId + email | **email only** | email    |
 * | signing view args  | email+name+clientUserId+returnUrl | **{id, email}** | token+uuid+email |
 * | auth scope         | account               | account                | **per-ENP token**   |
 *
 * Hence: `signReturnUrl` is accepted at creation (Adobe's constraint binds), the
 * party key is `email` with `qlegalUserId` as an optional refinement, and every
 * method takes a {@link SigningContext} so DocOnChain's per-ENP token stays an
 * adapter detail rather than leaking into callers.
 */

export type SigningProviderId = "doconchain" | "docusign" | "adobe_sign"

/**
 * Who the platform is acting as. DocOnChain mints a per-ENP JWT from this on
 * every call; DocuSign and Adobe are account-scoped and use it only for audit.
 */
export type SigningContext = {
	enpUserId: string
	enpEmail: string
	/** Tenant scope for file reads, where the adapter needs it. */
	subOrgIds?: string[]
}

export type SigningPartyRole = "principal" | "witness" | "notary"

/** Normalized party lifecycle. Never surface a raw vendor status string above an adapter. */
export type SigningPartyStatus = "pending" | "sent" | "completed" | "declined" | "unknown"

/** Normalized document lifecycle. */
export type SigningDocumentStatus =
	| "draft"
	| "sent"
	| "completed"
	| "voided"
	| "declined"
	| "unknown"

export type SigningPartyInput = {
	email: string
	name: string
	/**
	 * Stable QLegal user id. DocuSign binds it as `clientUserId` for embedded
	 * signing; Adobe has no equivalent and ignores it.
	 */
	qlegalUserId: string
	/** QLegal's own signing order. Whether the vendor enforces it is DS-TAB-2. */
	order: number
	role: SigningPartyRole
}

export type SigningPartyState = {
	/** The only identifier all three vendors return. Always lower-cased. */
	email: string
	name: string | null
	status: SigningPartyStatus
	/** DocuSign `clientUserId`. Null on Adobe and DocOnChain. */
	qlegalUserId: string | null
	/** DocuSign `recipientId`. Null on Adobe. */
	vendorPartyId: string | null
	completedAt: string | null
}

export type SigningDocumentState = {
	status: SigningDocumentStatus
	parties: SigningPartyState[]
	/**
	 * Whether signature fields have been placed. Adobe reports this directly
	 * (`hasFormFieldData`); the others cannot, and report `null` rather than a
	 * guess. Consumed by DS-TAB-3.
	 */
	fieldsPlaced: boolean | null
}

/**
 * What a vendor can actually do. Declared, never assumed: Adobe's
 * `updateDraftSigners` throws and it has no signature-image endpoint at all, so
 * a caller that needs either must be refused at selection time rather than
 * discovering a null mid-session.
 */
export type SigningCapabilities = {
	/** Adobe: false — its participant-set update API is unimplemented. */
	updateDraftParties: boolean
	/** Adobe: false — required by the ENB notarial book. */
	signatureImage: boolean
	/** Adobe: false — the return URL is bound once, at creation. */
	perPartyReturnUrl: boolean
	/** Adobe: true — only Adobe reports whether fields were placed. */
	reportsFieldPlacement: boolean
	/**
	 * Whether the vendor holds the document in a vault whose provenance the registry
	 * reads directly. DocOnChain does; DocuSign and Adobe do not, so for those the
	 * registry takes completion state from {@link DocumentSigningProvider.getState}
	 * instead. Per WN-215 the vault stays a DocOnChain capability, so this is a
	 * durable distinction rather than a migration artefact.
	 */
	vaultProvenance: boolean
}

export type SigningCapability = keyof SigningCapabilities

/** Thrown when a caller asks a provider for something it has not declared. */
export class UnsupportedSigningCapabilityError extends Error {
	constructor(
		readonly provider: SigningProviderId,
		readonly capability: SigningCapability
	) {
		super(
			`The configured signing provider (${provider}) does not support "${capability}". ` +
				`Select a provider that declares it, or use a flow that does not require it.`
		)
		this.name = "UnsupportedSigningCapabilityError"
	}
}

export interface DocumentSigningProvider {
	readonly id: SigningProviderId
	readonly capabilities: SigningCapabilities

	/** True only when this provider could actually authenticate right now. */
	isConfigured(): boolean

	createDraft(args: {
		ctx: SigningContext
		pdf: Buffer
		documentName: string
		parties: SigningPartyInput[]
		emailSubject?: string
		/**
		 * Adobe binds this at creation and cannot change it afterwards, so it is
		 * accepted here for every provider. DocuSign may still override per view.
		 */
		signReturnUrl?: string
		/** Password for the completed PDF, where the vendor enforces one (DS-SEAL-3). */
		documentPassword?: string
	}): Promise<{ vendorDocumentId: string }>

	/** Capability-gated: `updateDraftParties`. */
	updateDraftParties(args: {
		ctx: SigningContext
		vendorDocumentId: string
		parties: SigningPartyInput[]
	}): Promise<void>

	/** Where the ENP places signature fields — sender view / authoring / edit-draft link. */
	openAuthoringView(args: {
		ctx: SigningContext
		vendorDocumentId: string
		returnUrl?: string
	}): Promise<{ url: string }>

	/** The embedded view a single party signs in. Keyed on email, the common identifier. */
	openSigningView(args: {
		ctx: SigningContext
		vendorDocumentId: string
		party: { email: string; name?: string | null; qlegalUserId?: string | null }
		/** Ignored by providers without `perPartyReturnUrl`. */
		returnUrl?: string
	}): Promise<{ url: string }>

	send(args: { ctx: SigningContext; vendorDocumentId: string }): Promise<void>

	getState(args: { ctx: SigningContext; vendorDocumentId: string }): Promise<SigningDocumentState>

	/**
	 * Capability-gated: `signatureImage`. The ink signature a party applied, as a
	 * data URL, for the ENB notarial book. Null when the party has not signed.
	 */
	fetchSignatureImage(args: {
		ctx: SigningContext
		vendorDocumentId: string
		party: { email?: string | null; qlegalUserId?: string | null; vendorPartyId?: string | null }
	}): Promise<string | null>

	downloadCompletedPdf(args: { ctx: SigningContext; vendorDocumentId: string }): Promise<Buffer>
}

/** Guard helper so adapters refuse undeclared work identically. */
export function assertSigningCapability(
	provider: DocumentSigningProvider,
	capability: SigningCapability
): void {
	if (!provider.capabilities[capability]) {
		throw new UnsupportedSigningCapabilityError(provider.id, capability)
	}
}
