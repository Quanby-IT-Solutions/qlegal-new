"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import QRCode from "qrcode"

import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import type { BookingPurpose } from "@/features/consultation/lib/consultation-booking"
import { profileChatAuthPath } from "@/features/messages/lib/profile-chat-link"
import { publicProfilePath } from "@/features/public-profile/lib/public-profile-links"

interface ConsultationProfileChatQrProps {
	userId: string
	name: string
	kind?: "enp" | "lawyer"
	purpose?: BookingPurpose
	className?: string
	stacked?: boolean
	mobileProfileRow?: boolean
	/** Opens the chat modal on this page. Guests are sent to sign-in first. */
	onChat?: () => void
}

export function ConsultationProfileChatQr({
	userId,
	name,
	kind = "enp",
	purpose = "consultation",
	className,
	stacked = false,
	mobileProfileRow = false,
	onChat,
}: ConsultationProfileChatQrProps) {
	const router = useRouter()
	const { data: session } = authClient.useSession()
	const [src, setSrc] = React.useState<string | null>(null)
	const profilePath = publicProfilePath(userId)
	const authPath = profileChatAuthPath(userId, purpose)

	React.useEffect(() => {
		const url = `${window.location.origin}${profilePath}`
		let cancelled = false
		void QRCode.toDataURL(url, {
			margin: 1,
			width: 160,
			errorCorrectionLevel: "M",
		}).then(dataUrl => {
			if (!cancelled) setSrc(dataUrl)
		})
		return () => {
			cancelled = true
		}
	}, [profilePath])

	/**
	 * Signed in, the chat opens over the directory — nobody loses the card they
	 * were reading. Guests sign in and land back here with the modal reopened.
	 */
	function handleChat() {
		if (!session?.user) {
			router.push(authPath as Route)
			return
		}
		onChat?.()
	}

	return (
		<div
			className={cn(
				"flex items-center gap-4 sm:gap-5",
				stacked && !mobileProfileRow && "flex-col gap-2",
				mobileProfileRow && "flex-row flex-wrap justify-center gap-2 sm:flex-col",
				className
			)}
		>
			<div className="flex shrink-0 flex-col items-center gap-1">
				<div className="bg-background ring-border/70 size-24 overflow-hidden rounded-xl p-1 ring-1 sm:size-28">
					{src ? (
						// Data URL from the QR encoder; next/image does not accept this source.
						<img src={src} alt={`QR code to open ${name}'s public profile`} className="size-full" />
					) : null}
				</div>
				<span className="text-muted-foreground text-[0.65rem] font-medium tracking-wide uppercase">
					{kind === "enp" ? "ENP QR ID" : "Lawyer QR"}
				</span>
			</div>
			<div
				className={cn(
					"flex min-w-0 flex-col items-start gap-2",
					stacked && "items-center",
					mobileProfileRow && "basis-full flex-row justify-center sm:basis-auto sm:flex-col"
				)}
			>
				<button
					type="button"
					onClick={handleChat}
					className="border-primary/30 text-primary hover:bg-primary/5 inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium"
				>
					Chat with me
				</button>
			</div>
		</div>
	)
}
