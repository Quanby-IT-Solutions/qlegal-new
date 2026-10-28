"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"

import { consumePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { DmPeerChatSheet } from "@/features/messages/components/dm-peer-chat-sheet"
import { messagesThreadPath } from "@/features/messages/lib/profile-chat-link"

export interface ConsultationChatPeer {
	id: string
	name: string
	kind: "enp" | "lawyer"
}

/**
 * "Chat with me" from a directory card: a centred modal over the consultation
 * page. The thread is only created on the first send, and that send is also the
 * only thing that moves the user to their inbox.
 */
export function ConsultationChatDialog({
	peer,
	onClose,
}: {
	peer: ConsultationChatPeer | null
	onClose: () => void
}) {
	const router = useRouter()
	const meQuery = useAuthProfileMeQuery()
	const open = Boolean(peer)

	// A sign-in that came from this link has landed; drop the stored return path
	// so the next login goes wherever that login was for.
	React.useEffect(() => {
		if (!open) return
		consumePostLoginRedirect()
	}, [open])

	return (
		<DmPeerChatSheet
			presentation="modal"
			open={open}
			onOpenChange={next => {
				if (!next) onClose()
			}}
			peerUserId={peer?.id ?? null}
			peerName={peer?.name ?? "Profile"}
			contextLabel={peer?.kind === "enp" ? "Electronic Notary Public" : null}
			deferCreateUntilSend
			openSource="profile_qr"
			onSent={conversationId => {
				onClose()
				router.push(messagesThreadPath(meQuery.data?.role, conversationId) as Route)
			}}
		/>
	)
}
