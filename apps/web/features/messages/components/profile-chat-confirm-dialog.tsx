"use client"

import * as React from "react"
import type { Route } from "next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import type { DmPeerProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { consumePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { ConsultationProfileChatQr } from "@/features/consultation/components/consultation-profile-chat-qr"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useDmPeerProfileQuery } from "@/features/messages/api/messages.hooks"
import { DmPeerChatSheet } from "@/features/messages/components/dm-peer-chat-sheet"
import { useMessagesContext } from "@/features/messages/context/messages-context"
import { messagesThreadPath } from "@/features/messages/lib/profile-chat-link"

const MAX_VISIBLE_SPECIALIZATIONS = 3

function clearProfileChatQuery(
	router: ReturnType<typeof useRouter>,
	pathname: string,
	searchParams: URLSearchParams
) {
	const next = new URLSearchParams(searchParams.toString())
	next.delete("with")
	const query = next.toString()
	router.replace((query ? `${pathname}?${query}` : pathname) as Route)
}

export function ProfileChatConfirmDialog() {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const { profileChatPeerId, setSelectedId, startConversationWithPeer } = useMessagesContext()
	const profileQuery = useDmPeerProfileQuery(profileChatPeerId || null)
	const meQuery = useAuthProfileMeQuery()
	const profile = profileQuery.data as DmPeerProfile | null | undefined
	const open = Boolean(profileChatPeerId)

	React.useEffect(() => {
		if (!open) return
		consumePostLoginRedirect()
	}, [open])

	function close() {
		clearProfileChatQuery(router, pathname, searchParams)
	}

	async function handleSent(conversationId: string) {
		if (!profileChatPeerId) return
		const result = await startConversationWithPeer(profileChatPeerId, conversationId, "profile_qr")
		setSelectedId(conversationId)
		if (!result.ok) {
			toast.error(result.message ?? "Could not open the conversation. Please try again.")
		}
		clearProfileChatQuery(router, pathname, searchParams)
		router.push(messagesThreadPath(meQuery.data?.role, conversationId, pathname) as Route)
	}

	const isEnp = profile?.role === "ENP"
	const specializations = profile?.legalSpecializations ?? []
	const visibleSpecializations = specializations.slice(0, MAX_VISIBLE_SPECIALIZATIONS)
	const hiddenCount = Math.max(0, specializations.length - visibleSpecializations.length)

	return (
		<DmPeerChatSheet
			open={open}
			onOpenChange={next => {
				if (!next) close()
			}}
			peerUserId={profileChatPeerId || null}
			peerName={profile?.name ?? "Profile"}
			contextLabel={isEnp ? "Electronic Notary Public" : null}
			deferCreateUntilSend
			openSource="profile_qr"
			onSent={conversationId => {
				void handleSent(conversationId)
			}}
			headerExtra={
				profileChatPeerId ? (
					<div className="mt-3 flex items-start gap-3">
						<ConsultationProfileChatQr
							userId={profileChatPeerId}
							name={profile?.name ?? "this ENP"}
							kind={isEnp ? "enp" : "lawyer"}
						/>
						<div className="min-w-0 flex-1 space-y-2">
							{visibleSpecializations.length > 0 ? (
								<div className="flex flex-wrap gap-1.5">
									{visibleSpecializations.map(item => (
										<Badge
											key={item}
											variant="outline"
											className="h-5 px-2 text-[0.7rem] font-normal"
										>
											{item}
										</Badge>
									))}
									{hiddenCount > 0 ? (
										<Badge variant="outline" className="h-5 px-2 text-[0.7rem] font-normal">
											+{hiddenCount}
										</Badge>
									) : null}
								</div>
							) : (
								<p className="text-muted-foreground text-xs">
									{isEnp ? "Message this Electronic Notary Public." : "Message this person."}
								</p>
							)}
						</div>
					</div>
				) : null
			}
		/>
	)
}
