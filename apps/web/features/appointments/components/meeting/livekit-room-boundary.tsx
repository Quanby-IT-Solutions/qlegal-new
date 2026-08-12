"use client"

import type * as React from "react"
import { ConnectionStateToast, LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react"

import "@livekit/components-styles"

export function LiveKitRoomBoundary({
	children,
	className,
	onConnected,
	onDisconnected,
	onError,
	serverUrl,
	token,
}: {
	children: React.ReactNode
	className?: string
	onConnected?: () => void
	onDisconnected?: () => void
	onError?: (error: Error) => void
	serverUrl: string
	token: string
}) {
	return (
		<LiveKitRoom
			serverUrl={serverUrl}
			token={token}
			connect
			audio
			video
			onConnected={onConnected}
			onDisconnected={onDisconnected}
			onError={onError}
			className={className}
		>
			<ConnectionStateToast />
			<RoomAudioRenderer />
			{children}
		</LiveKitRoom>
	)
}
