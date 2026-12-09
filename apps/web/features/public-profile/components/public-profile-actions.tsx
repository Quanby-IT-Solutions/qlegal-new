"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { Sent02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { needsPlatformEntryModal } from "@/features/auth/lib/terms-platform-entry-gate"
import {
	ConsultationChatDialog,
	type ConsultationChatPeer,
} from "@/features/consultation/components/consultation-chat-dialog"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

import {
	publicProfileMessageAuthPath,
	publicProfileMessageReturnPath,
} from "../lib/public-profile-links"
import { usePublicProfileIntent } from "./public-profile-intent-provider"

export const PUBLIC_PROFILE_BOOKING_ANCHOR = "book"

/**
 * **Message** (every viewer except the owner) and, on narrow screens, **Book now**.
 *
 * Message reuses `ConsultationChatDialog` exactly as the directory's "Chat with me" does: no new
 * API. Opening it creates nothing; the first send starts or reuses the thread. A guest goes to
 * sign-in and comes back to this page with the chat reopened. A signed-in viewer who still needs
 * platform entry is sent to `/platform-entry` first (messaging APIs require terms/KYC).
 */
export function PublicProfileActions({
	profile,
	isLoggedIn,
	isOwner,
}: {
	profile: { id: string; displayName: string; kind: "enp" | "lawyer" }
	isLoggedIn: boolean
	isOwner: boolean
}) {
	const router = useRouter()
	const { intent, consumeIntent } = usePublicProfileIntent()
	const [chatPeer, setChatPeer] = React.useState<ConsultationChatPeer | null>(null)
	const meQuery = useAuthProfileMeQuery(undefined, { enabled: isLoggedIn && !isOwner })
	const me = meQuery.data
	const meReady = !meQuery.isLoading && !meQuery.isPending
	const needsPlatformEntry = Boolean(
		me &&
			needsPlatformEntryModal({
				termsAcceptedAt: me.termsAcceptedAt ?? null,
				identityStatus: me.identityStatus,
				role: me.role,
			})
	)

	function goToPlatformEntryForMessage() {
		savePostLoginRedirect(publicProfileMessageReturnPath(profile.id))
		router.push("/platform-entry" as Route)
	}

	function openChat() {
		setChatPeer({ id: profile.id, name: profile.displayName, kind: profile.kind })
	}

	// Back from sign-in / platform-entry with `?action=message`: reopen the chat once. The
	// provider has already refused this for guests and for the owner.
	React.useEffect(() => {
		if (intent?.action !== "message") return
		if (!isLoggedIn || isOwner) {
			consumeIntent()
			return
		}
		// Wait for /profile/me so we do not open a chat the API will 403.
		if (!meReady) return
		consumeIntent()
		if (!me || needsPlatformEntry) {
			goToPlatformEntryForMessage()
			return
		}
		openChat()
		// profile fields are stable for this page; reopen once per message intent.
		// eslint-disable-next-line react-hooks/exhaustive-deps -- intentional one-shot on intent
	}, [consumeIntent, intent, isLoggedIn, isOwner, me, meReady, needsPlatformEntry, profile.id])

	if (isOwner) return null

	function openMessage() {
		if (!isLoggedIn) {
			router.push(publicProfileMessageAuthPath(profile.id) as Route)
			return
		}
		if (!meReady) return
		if (!me || needsPlatformEntry) {
			goToPlatformEntryForMessage()
			return
		}
		openChat()
	}

	return (
		<>
			<div className="grid w-full grid-cols-2 gap-2 md:flex md:w-auto md:shrink-0">
				<Button
					type="button"
					variant="outline"
					className="h-11 gap-2 px-4 md:ml-auto"
					aria-label={`Message ${profile.displayName}`}
					onClick={openMessage}
				>
					<HugeiconsIcon icon={Sent02Icon} size={18} aria-hidden="true" />
					Message
				</Button>
				<a
					href={`#${PUBLIC_PROFILE_BOOKING_ANCHOR}`}
					className={cn(buttonVariants({ variant: "default" }), "h-11 px-4 md:hidden")}
				>
					Book now
				</a>
			</div>
			{isLoggedIn ? (
				<ConsultationChatDialog peer={chatPeer} onClose={() => setChatPeer(null)} />
			) : null}
		</>
	)
}
