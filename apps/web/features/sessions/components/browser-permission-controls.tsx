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
	/** Takes track constraint sets, not booleans: `{ audio: true }` throws a TypeError. */
	setConstraints?: (constraints: {
		audio?: MediaTrackConstraintSet
		video?: MediaTrackConstraintSet
	}) => void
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

/** Compact lobby: a full-width, 44px-high control so the native element is easy to tap. */
const touchControlStyle: React.CSSProperties = {
	display: "flex",
	alignItems: "center",
	justifyContent: "center",
	boxSizing: "border-box",
	width: "100%",
	minHeight: "44px",
}

/**
 * Chrome's `<geolocation>` control. A click opens the browser permission prompt,
 * including the recovery prompt after location was blocked. Other browsers show
 * the fallback button, which calls the Geolocation API from that click.
 */
export function BrowserLocationEnable({
	onPosition,
	onDenied,
	fallbackClassName,
	touchSize = false,
}: {
	onPosition: (position: GeolocationPosition) => void
	onDenied: () => void
	/** Extra classes for the fallback button, e.g. a 44px touch size on the compact lobby. */
	fallbackClassName?: string
	/** Make the native control full width and at least 44px high. */
	touchSize?: boolean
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
		{
			ref,
			accuracymode: "precise",
			style: touchSize ? { ...browserControlStyle, ...touchControlStyle } : browserControlStyle,
		},
		<button
			type="button"
			className={cn(buttonVariants({ size: "sm" }), fallbackClassName)}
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
	touchSize = false,
}: {
	onStream: (stream: MediaStream) => void
	children: React.ReactNode
	/** Make the native control full width and at least 44px high. */
	touchSize?: boolean
}) {
	const ref = React.useRef<HTMLElement>(null)
	const onStreamRef = React.useRef(onStream)

	React.useEffect(() => {
		onStreamRef.current = onStream
	}, [onStream])

	React.useEffect(() => {
		const element = ref.current as UserMediaControl | null
		if (!element || !("HTMLUserMediaElement" in window)) return
		// An empty set asks for the device with default settings. The element always requests
		// both devices. A throw here ran inside this effect, so the denied state took the whole
		// lobby down to the "Something went wrong" screen instead of showing this control.
		try {
			element.setConstraints?.({ audio: {}, video: {} })
		} catch {
			// The element keeps its default request for both devices.
		}
		const onStreamEvent = () => {
			if (element.stream) onStreamRef.current(element.stream)
		}
		element.addEventListener("stream", onStreamEvent)
		return () => element.removeEventListener("stream", onStreamEvent)
	}, [])

	// eslint-disable-next-line react-hooks/refs
	return React.createElement(
		"usermedia",
		{ ref, style: touchSize ? { ...browserControlStyle, ...touchControlStyle } : browserControlStyle },
		children
	)
}
