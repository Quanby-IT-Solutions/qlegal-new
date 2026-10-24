"use client"

import * as React from "react"
import QRCode from "qrcode"

import { profileChatAuthPath } from "@/features/messages/lib/profile-chat-link"

interface ConsultationProfileChatQrProps {
	userId: string
	name: string
}

export function ConsultationProfileChatQr({ userId, name }: ConsultationProfileChatQrProps) {
	const [src, setSrc] = React.useState<string | null>(null)

	React.useEffect(() => {
		const url = `${window.location.origin}${profileChatAuthPath(userId)}`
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
	}, [userId])

	return (
		<div className="border-border/70 bg-background flex items-center gap-3 rounded-xl border p-2.5">
			<div className="bg-muted size-20 shrink-0 overflow-hidden rounded-lg">
				{src ? (
					// Data URL from the QR encoder; next/image does not accept this source.
					<img src={src} alt={`QR code to message ${name} on QChat`} className="size-20" />
				) : null}
			</div>
			<div className="min-w-0">
				<p className="text-foreground text-sm font-medium">Message on QChat</p>
				<p className="text-muted-foreground text-xs leading-relaxed">
					Scan to sign in and open a chat with {name}. No search needed.
				</p>
			</div>
		</div>
	)
}
