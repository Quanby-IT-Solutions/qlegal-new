"use client"

import { useEnpClientJoinLinkQuery } from "@/features/enp-client-invite/api/enp-client-invite.hooks"
import { ClientInviteSidebarQr } from "@/features/navigation/components/client-invite-sidebar-qr"

const HIDDEN_STORAGE_KEY = "qlegal.enpClientInvite.sidebarHidden"
const EXPANDED_STORAGE_KEY = "qlegal.enpClientInvite.sidebarExpanded"

export function EnpClientInviteSidebarQr({
	enabled,
	className,
}: {
	/** True for certified independent (non-firm) ENPs. */
	enabled: boolean
	className?: string
}) {
	const joinLinkQ = useEnpClientJoinLinkQuery(enabled)
	const inviteUrl = joinLinkQ.data?.inviteUrl ?? ""
	const displayName = joinLinkQ.data?.enpDisplayName ?? "Your profile"

	if (!enabled) return null
	if (joinLinkQ.isError) return null
	if (!joinLinkQ.isPending && !inviteUrl) return null

	return (
		<ClientInviteSidebarQr
			className={className}
			hiddenStorageKey={HIDDEN_STORAGE_KEY}
			expandedStorageKey={EXPANDED_STORAGE_KEY}
			pending={joinLinkQ.isPending || !inviteUrl}
			inviteUrl={inviteUrl}
			displayName={displayName}
			qrLabel={`Client upload QR for ${displayName}`}
		/>
	)
}
