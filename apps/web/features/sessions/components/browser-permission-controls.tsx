"use client"

import * as React from "react"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

interface GeolocationControl extends HTMLElement {
	position: GeolocationPosition | null
	error: GeolocationPositionError | null
}

interface UserMediaControl extends HTMLElement {
	stream: MediaStream | null
	setConstraints?: (constraints: MediaStreamConstraints) => void
}

const browserControlStyle: React.CSSProperties = {
	color: "var(--primary-foreground)",
	backgroundColor: "var(--primary)",
	fontSize: "14px",
	fontWeight: 600,
	lineHeight: "normal",
	borderRadius: "8px",
	padding: "6px 12px",
	border: "1px solid transparent",
	cursor: "pointer",
}

/**
 * Chrome's `<geolocation>` control. A click opens the browser permission prompt,
 * including the recovery prompt after location was blocked. Other browsers show
 * the fallback button, which calls the Geolocation API from that click.
 */
export function BrowserLocationEnable({
	onPosition,
	onDenied,
}: {
	onPosition: (position: GeolocationPosition) => void
	onDenied: () => void
}) {
	const ref = React.useRef<HTMLElement>(null)
	const onPositionRef = React.useRef(onPosition)
	const onDeniedRef = React.useRef(onDenied)

	React.useEffect(() => {
		onPositionRef.current = onPosition
		onDeniedRef.current = onDenied
	}, [onDenied, onPosition])

	React.useEffect(() => {
		const element = ref.current
		if (!element || !("HTMLGeolocationElement" in window)) return
		const onLocation = () => {
			const control = element as GeolocationControl
			if (control.position) onPositionRef.current(control.position)
			else onDeniedRef.current()
		}
		element.addEventListener("location", onLocation)
		return () => element.removeEventListener("location", onLocation)
	}, [])

	return React.createElement(
		"geolocation",
		// eslint-disable-next-line react-hooks/refs
		{ ref, accuracymode: "precise", style: browserControlStyle },
		<button
			type="button"
			className={cn(buttonVariants({ size: "sm" }))}
			onClick={() => {
				if (!navigator.geolocation) {
					onDeniedRef.current()
					return
				}
				navigator.geolocation.getCurrentPosition(
					position => onPositionRef.current(position),
					() => onDeniedRef.current(),
					{ enableHighAccuracy: true, maximumAge: 0, timeout: 45_000 }
				)
			}}
		>
			Use precise location
		</button>
	)
}

/**
 * Chrome's `<usermedia>` control. A click opens the camera and microphone prompt,
 * including after those permissions were blocked. Other browsers show `fallback`.
 */
export function BrowserCameraEnable({
	onStream,
	children,
}: {
	onStream: (stream: MediaStream) => void
	children: React.ReactNode
}) {
	const ref = React.useRef<HTMLElement>(null)
	const onStreamRef = React.useRef(onStream)

	React.useEffect(() => {
		onStreamRef.current = onStream
	}, [onStream])

	React.useEffect(() => {
		const element = ref.current as UserMediaControl | null
		if (!element || !("HTMLUserMediaElement" in window)) return
		element.setConstraints?.({ audio: true, video: true })
		const onStreamEvent = () => {
			if (element.stream) onStreamRef.current(element.stream)
		}
		element.addEventListener("stream", onStreamEvent)
		return () => element.removeEventListener("stream", onStreamEvent)
	}, [])

	// eslint-disable-next-line react-hooks/refs
	return React.createElement("usermedia", { ref, style: browserControlStyle }, children)
}
