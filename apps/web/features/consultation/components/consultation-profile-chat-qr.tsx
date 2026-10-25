"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import QRCode from "qrcode"

import { authClient } from "@/services/better-auth/auth-client"
import { profileChatAuthPath, profileChatPath } from "@/features/messages/lib/profile-chat-link"

interface ConsultationProfileChatQrProps {
	userId: string
	name: string
	kind?: "enp" | "lawyer"
}

export function ConsultationProfileChatQr({
	userId,
	name,
	kind = "enp",
}: ConsultationProfileChatQrProps) {
	const { data: session } = authClient.useSession()
	const [src, setSrc] = React.useState<string | null>(null)
	const authPath = profileChatAuthPath(userId)
	const chatPath = session?.user ? profileChatPath(userId) : authPath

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
			<Link
				href={chatPath as Route}
				className="text-primary text-center text-xs font-medium underline-offset-2 hover:underline"
			>
				Chat with me
			</Link>
		</div>
	)
}
