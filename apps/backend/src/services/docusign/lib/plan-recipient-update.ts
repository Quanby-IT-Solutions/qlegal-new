/**
 * Decide how to bring an envelope's recipients in line with QLegal's signer list
 * without destroying the fields the ENP placed.
 *
 * In DocuSign a tab belongs to a recipient. `deleteRecipients` therefore deletes
 * that recipient's tabs with them, and the previous implementation deleted and
 * recreated every recipient unconditionally. An ENP who placed signature fields
 * in Sender View and then returned to QLegal without pressing Send had the whole
 * plot silently erased: the envelope went out with no fields and every signer had
 * to drag their own signature in.
 *
 * Kept pure so the decision is testable without the DocuSign SDK.
 */

export type ExistingRecipient = {
	recipientId?: string | null
	email?: string | null
	name?: string | null
	routingOrder?: string | null
	clientUserId?: string | null
	roleName?: string | null
	/** Whatever `listRecipients({ includeTabs: true })` returned for this recipient. */
	tabs?: unknown
}

export type DesiredRecipient = {
	email: string
	name: string
	clientUserId: string
	routingOrder: number
	role?: string
}

export type RecipientUpdatePlan =
	/** The signer set already matches — leave the envelope alone and keep the tabs. */
	| { action: "keep"; reason: string }
	/**
	 * The signer set genuinely changed, so recipients must be rebuilt. Any tabs the
	 * ENP already placed are carried across, keyed by email, so a witness added
	 * after plotting does not cost the plot.
	 */
	| { action: "rebuild"; tabsByEmail: Map<string, unknown> }

const normalizeEmail = (value: string | null | undefined): string =>
	(value ?? "").trim().toLowerCase()

/** Identity of a recipient for comparison purposes. Name is excluded deliberately: */
// DocuSign's Sender View lets the sender correct a display name, and re-plotting
// because someone fixed a typo would destroy the fields.
function identity(email: string, clientUserId: string, routingOrder: string): string {
	return [normalizeEmail(email), clientUserId.trim(), routingOrder.trim()].join("|")
}

export function planRecipientUpdate(
	existing: ExistingRecipient[],
	desired: DesiredRecipient[]
): RecipientUpdatePlan {
	const existingWithId = existing.filter(r => Boolean(r.recipientId?.trim()))

	if (!existingWithId.length) {
		return { action: "rebuild", tabsByEmail: new Map() }
	}

	const existingKeys = new Set(
		existingWithId.map(r =>
			identity(r.email ?? "", r.clientUserId ?? "", String(r.routingOrder ?? ""))
		)
	)
	const desiredKeys = new Set(
		desired.map((d, index) => identity(d.email, d.clientUserId, String(d.routingOrder ?? index + 1)))
	)

	const sameSize = existingKeys.size === desiredKeys.size
	const sameMembers = sameSize && [...desiredKeys].every(k => existingKeys.has(k))
	if (sameMembers) {
		return {
			action: "keep",
			reason: `recipient set unchanged (${desiredKeys.size} signer(s)) — preserving placed fields`,
		}
	}

	// Carry any placed tabs across the rebuild, keyed on the one identifier every
	// vendor agrees on.
	const tabsByEmail = new Map<string, unknown>()
	for (const r of existingWithId) {
		const email = normalizeEmail(r.email)
		if (email && r.tabs && hasAnyTab(r.tabs)) tabsByEmail.set(email, r.tabs)
	}
	return { action: "rebuild", tabsByEmail }
}

/** True when a recipient's tab bag actually holds a field, not just empty arrays. */
export function hasAnyTab(tabs: unknown): boolean {
	if (!tabs || typeof tabs !== "object") return false
	return Object.values(tabs as Record<string, unknown>).some(
		value => Array.isArray(value) && value.length > 0
	)
}

/**
 * Strip vendor-assigned ids so a tab can be re-attached to a freshly created
 * recipient. Leaving `tabId`/`recipientId` in place makes DocuSign reject the tab
 * as belonging to a recipient that no longer exists.
 */
export function stripTabIdentifiers(tabs: unknown): unknown {
	if (!tabs || typeof tabs !== "object") return tabs
	const out: Record<string, unknown> = {}
	for (const [group, value] of Object.entries(tabs as Record<string, unknown>)) {
		if (!Array.isArray(value)) continue
		out[group] = value.map(tab => {
			if (!tab || typeof tab !== "object") return tab
			const { tabId: _tabId, recipientId: _recipientId, ...rest } = tab as Record<string, unknown>
			return rest
		})
	}
	return out
}
