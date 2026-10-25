"use client"

import * as React from "react"
import type { Route } from "next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import type { DmPeerProfile } from "@repo/contracts"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { getInitials } from "@/core/lib/utils"
import { consumePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { ConsultationProfileChatQr } from "@/features/consultation/components/consultation-profile-chat-qr"
import { useDmPeerProfileQuery } from "@/features/messages/api/messages.hooks"
import { useMessagesContext } from "@/features/messages/context/messages-context"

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
	const { profileChatPeerId, isOpeningConversation, startConversationWithPeer } =
		useMessagesContext()
	const profileQuery = useDmPeerProfileQuery(profileChatPeerId || null)
	const profile = profileQuery.data as DmPeerProfile | null | undefined
	const open = Boolean(profileChatPeerId)

	React.useEffect(() => {
		if (!open) return
		consumePostLoginRedirect()
	}, [open])

	function close() {
		clearProfileChatQuery(router, pathname, searchParams)
	}

	async function startChat() {
		if (!profileChatPeerId) return
		const result = await startConversationWithPeer(profileChatPeerId, null, "profile_qr")
		if (!result.ok) {
			toast.error(result.message ?? "Could not start the conversation. Please try again.")
			return
		}
		close()
	}

	const isEnp = profile?.role === "ENP"
	const specializations = profile?.legalSpecializations ?? []
	const visibleSpecializations = specializations.slice(0, MAX_VISIBLE_SPECIALIZATIONS)
	const hiddenCount = Math.max(0, specializations.length - visibleSpecializations.length)

	return (
		<Dialog
			open={open}
			onOpenChange={next => {
				if (!next) close()
			}}
		>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>You are messaging</DialogTitle>
					<DialogDescription>
						{isEnp
							? "You are about to start a conversation with this Electronic Notary Public (ENP)."
							: "You are about to start a conversation with this person."}
					</DialogDescription>
				</DialogHeader>

				{profileQuery.isLoading ? (
					<p className="text-muted-foreground text-sm">Loading profile…</p>
				) : (
					<div className="border-border/70 space-y-4 rounded-xl border p-3">
						<div className="flex min-w-0 gap-3">
							<Avatar className="size-16 shrink-0 rounded-xl">
								<AvatarImage src={profile?.image ?? undefined} alt="" className="object-cover" />
								<AvatarFallback className="rounded-xl">
									{getInitials(profile?.name ?? "")}
								</AvatarFallback>
							</Avatar>
							<div className="min-w-0 flex-1 space-y-2">
								<div className="flex min-w-0 items-center gap-2">
									<p className="truncate text-base font-semibold">{profile?.name ?? "Profile"}</p>
									{isEnp ? (
										<Badge className="h-5 shrink-0 px-2 text-[0.7rem]">ENP</Badge>
									) : profile?.role ? (
										<Badge variant="secondary" className="h-5 shrink-0 px-2 text-[0.7rem]">
											{profile.role}
										</Badge>
									) : null}
								</div>
								<p className="text-muted-foreground text-sm">
									{profile?.location ?? "Philippines"}
									<span className="mx-1.5">•</span>
									{profile?.isOnline ? "Online" : "Offline"}
								</p>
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
								) : null}
								<div className="flex flex-wrap gap-1.5">
									{isEnp && profile?.isVerified ? (
										<Badge
											variant="outline"
											className="h-5 border-emerald-200 px-2 text-[0.7rem] text-emerald-700"
										>
											Verified ENP
										</Badge>
									) : null}
									{profile?.scAccredited ? (
										<Badge
											variant="outline"
											className="h-5 border-sky-200 px-2 text-[0.7rem] text-sky-700"
										>
											SC Accredited
										</Badge>
									) : null}
								</div>
							</div>
						</div>

						<div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)]">
							{profileChatPeerId ? (
								<ConsultationProfileChatQr
									userId={profileChatPeerId}
									name={profile?.name ?? "this ENP"}
									kind={isEnp ? "enp" : "lawyer"}
								/>
							) : null}
							<div className="space-y-2 text-sm">
								{isEnp ? (
									<div>
										<p className="font-medium">Remote notarization</p>
										<p className="text-muted-foreground text-xs leading-relaxed">
											Notarize your documents online, anywhere in the Philippines.
										</p>
									</div>
								) : null}
								<div>
									<p className="text-muted-foreground text-xs">Location</p>
									<p>{profile?.location ?? "Philippines"}</p>
								</div>
								{profile?.commissionNo ? (
									<div>
										<p className="text-muted-foreground text-xs">ENP Number</p>
										<p>{profile.commissionNo}</p>
									</div>
								) : null}
							</div>
						</div>
					</div>
				)}

				<Button
					type="button"
					className="w-full"
					disabled={!profileChatPeerId || isOpeningConversation || profileQuery.isLoading}
					onClick={() => {
						void startChat()
					}}
				>
					{isOpeningConversation ? "Opening chat…" : "Start Chat"}
				</Button>
			</DialogContent>
		</Dialog>
	)
}
