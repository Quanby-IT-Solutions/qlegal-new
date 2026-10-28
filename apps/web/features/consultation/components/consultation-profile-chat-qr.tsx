"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import QRCode from "qrcode"

import { authClient } from "@/services/better-auth/auth-client"
import type { BookingPurpose } from "@/features/consultation/lib/consultation-booking"
import { profileChatAuthPath } from "@/features/messages/lib/profile-chat-link"

interface ConsultationProfileChatQrProps {
	userId: string
	name: string
	kind?: "enp" | "lawyer"
	purpose?: BookingPurpose
	/** Opens the chat modal on this page. Guests are sent to sign-in first. */
	onChat?: () => void
}

export function ConsultationProfileChatQr({
	userId,
	name,
	kind = "enp",
	purpose = "consultation",
	onChat,
}: ConsultationProfileChatQrProps) {
	const router = useRouter()
	const { data: session } = authClient.useSession()
	const [src, setSrc] = React.useState<string | null>(null)
	const authPath = profileChatAuthPath(userId, purpose)

	React.useEffect(() => {
		const url = `${window.location.origin}${authPath}`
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
	}, [authPath])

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
		<div className="flex w-24 shrink-0 flex-col items-center gap-1">
			<div className="bg-muted size-20 overflow-hidden rounded-lg">
				{src ? (
					// Data URL from the QR encoder; next/image does not accept this source.
					<img src={src} alt={`QR code to message ${name} on QChat`} className="size-20" />
				) : null}
			</div>
			<p className="text-muted-foreground text-center text-[0.65rem] font-medium tracking-wide uppercase">
				{kind === "enp" ? "ENP QR ID" : "Lawyer QR"}
			</p>
			<button
				type="button"
				onClick={handleChat}
				className="text-primary text-center text-xs font-medium underline-offset-2 hover:underline"
			>
				Chat with me
			</button>
		</div>
	)
}
