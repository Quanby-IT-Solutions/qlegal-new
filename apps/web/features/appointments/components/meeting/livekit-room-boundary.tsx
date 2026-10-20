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
	/** When false, join without publishing camera (user can enable from the control bar). */
	video = true,
	connect = true,
}: {
	children: React.ReactNode
	className?: string
	onConnected?: () => void
	onDisconnected?: () => void
	onError?: (error: Error) => void
	serverUrl: string
	token: string
	video?: boolean
	connect?: boolean
}) {
	return (
		<LiveKitRoom
			serverUrl={serverUrl}
			token={token}
			connect={connect}
			audio
			video={video}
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
