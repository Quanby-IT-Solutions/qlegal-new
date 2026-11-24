"use client"

import { useFirmClientJoinLinkQuery } from "@/features/firm-client-invite/api/firm-client-invite.hooks"
import { ClientInviteSidebarQr } from "@/features/navigation/components/client-invite-sidebar-qr"

const HIDDEN_STORAGE_KEY = "qlegal.firmClientInvite.sidebarHidden"
const EXPANDED_STORAGE_KEY = "qlegal.firmClientInvite.sidebarExpanded"

export function FirmClientInviteSidebarQr({
	enabled,
	orgName,
	className,
}: {
	/** True while the ENP is working inside a firm workspace. */
	enabled: boolean
	orgName: string
	className?: string
}) {
	const joinLinkQ = useFirmClientJoinLinkQuery(enabled)
	const inviteUrl = joinLinkQ.data?.inviteUrl ?? ""
	const displayName = joinLinkQ.data?.orgName ?? orgName

	if (!enabled) return null
	if (joinLinkQ.isError) return null
	if (!joinLinkQ.isPending && !inviteUrl) return null

	return (
		<ClientInviteSidebarQr
			className={className}
			hiddenStorageKey={HIDDEN_STORAGE_KEY}
			expandedStorageKey={EXPANDED_STORAGE_KEY}
			title="Client invite"
			pending={joinLinkQ.isPending || !inviteUrl}
			inviteUrl={inviteUrl}
			displayName={displayName}
			qrLabel={`Invite QR for ${displayName}`}
			downloadFilePrefix="quanby-firm-client-invite"
		/>
	)
}
