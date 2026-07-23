import type { DoconchainAdapterService } from "./doconchain-adapter.service"

/**
 * Ensure an ENP email is a Joined member of the firm DocOnChain sub-org that owns
 * the client_key/secret used for /generate/token. Searches parent + prior firm UUIDs
 * (Admin move audit) so a key recreate does not leave the ENP stranded on the old org.
 */
export async function ensureEnpMemberOfFirmDoconchainSubOrg(args: {
	dc: DoconchainAdapterService
	firmDoconchainSubOrgUuid: string
	enpEmail: string
	enpFirstName?: string
	enpLastName?: string
	alsoSearchOrganizationUuids?: string[]
	log?: { warn: (msg: string) => void; debug?: (msg: string) => void }
}): Promise<void> {
	const uuid = args.firmDoconchainSubOrgUuid.trim()
	const email = args.enpEmail.trim().toLowerCase()
	if (!uuid || !email) return

	const alsoSearch = [
		...new Set(
			(args.alsoSearchOrganizationUuids ?? [])
				.map(u => u.trim())
				.filter(u => u && u !== uuid)
		),
	]

	try {
		const members = await args.dc.listSubOrganizationMembers(uuid)
		if (members.some(m => m.email.trim().toLowerCase() === email)) {
			args.log?.debug?.(
				`ENP ${email} already listed on DocOnChain firm sub-org …${uuid.slice(-12)}`
			)
			args.dc.clearTokenCooldownsForEmail(email)
			args.dc.clearTokenCacheForEmail(email)
			return
		}
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e)
		args.log?.warn(`Could not list DocOnChain firm members before mint: ${msg.slice(0, 160)}`)
	}

	const organizationId = await args.dc.resolveOrganizationNumericIdByUuid(uuid)
	if (!organizationId) {
		throw new Error(
			`Could not resolve DocOnChain numeric id for firm sub-org …${uuid.slice(-12)}`
		)
	}

	args.log?.warn(
		`ENP ${email} not on DocOnChain firm …${uuid.slice(-12)} — moving/joining before minting with firm API keys`
	)

	const result = await args.dc.inviteOrMoveMemberToOrganization({
		email: args.enpEmail.trim(),
		firstName: args.enpFirstName?.trim() || "ENP",
		lastName: args.enpLastName?.trim() || "Member",
		role: "Member",
		organizationId,
		alsoSearchOrganizationUuids: alsoSearch,
	})

	args.log?.warn(
		`DocOnChain membership ${result.action} for ${email} → firm …${uuid.slice(-12)}${
			result.message ? `: ${result.message.slice(0, 120)}` : ""
		}`
	)

	// Verify they appear under the firm that owns the client_key (auto-join can no-op).
	const after = await args.dc.listSubOrganizationMembers(uuid)
	const present = after.some(m => m.email.trim().toLowerCase() === email)
	if (!present) {
		throw new Error(
			`ENP ${email} is still not a member of DocOnChain firm …${uuid.slice(-12)} after ${result.action}. ` +
				`Admin → Sub-organizations → move this ENP into the firm, then retry.`
		)
	}

	args.dc.clearTokenCooldownsForEmail(email)
	args.dc.clearTokenCacheForEmail(email)
}
