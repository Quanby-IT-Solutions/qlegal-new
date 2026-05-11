"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import { env } from "@/env"

function staticMapUrl(lat: number, lng: number, apiKey: string): string {
	const center = `${lat},${lng}`
	const marker = `color:red|${lat},${lng}`
	return `https://maps.googleapis.com/maps/api/staticmap?center=${encodeURIComponent(center)}&zoom=14&size=640x280&scale=2&markers=${encodeURIComponent(marker)}&key=${encodeURIComponent(apiKey)}`
}

async function googleReverseGeocode(lat: number, lng: number, key: string): Promise<string | null> {
	const url = new URL("https://maps.googleapis.com/maps/api/geocode/json")
	url.searchParams.set("latlng", `${lat},${lng}`)
	url.searchParams.set("key", key.trim())
	const res = await fetch(url.toString())
	if (!res.ok) return null
	const data = (await res.json()) as {
		status: string
		results?: Array<{ formatted_address: string }>
	}
	if (data.status !== "OK" || !data.results?.length) return null
	return data.results[0]?.formatted_address ?? null
}

/** Fallback when Google is unavailable — single user lookups only (OSM usage policy). */
async function nominatimReverseGeocode(lat: number, lng: number): Promise<string | null> {
	const url = new URL("https://nominatim.openstreetmap.org/reverse")
	url.searchParams.set("format", "jsonv2")
	url.searchParams.set("lat", String(lat))
	url.searchParams.set("lon", String(lng))

	const res = await fetch(url.toString(), {
		headers: {
			Accept: "application/json",
			"Accept-Language": "en",
		},
	})
	if (!res.ok) return null
	const data = (await res.json()) as { display_name?: string }
	return data.display_name?.trim() || null
}

async function resolveApproximateAddress(lat: number, lng: number, googleKey?: string): Promise<string | null> {
	const trimmedKey = googleKey?.trim()
	if (trimmedKey) {
		const googleAddr = await googleReverseGeocode(lat, lng, trimmedKey)
		if (googleAddr) return googleAddr
	}
	return nominatimReverseGeocode(lat, lng)
}

interface LobbyGeolocationCheckProps {
	/** When true, parent enables the "Continue" action. */
	onVerifiedChange: (verified: boolean) => void
}

export function LobbyGeolocationCheck({ onVerifiedChange }: LobbyGeolocationCheckProps) {
	const apiKey = env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
	const [state, setState] = React.useState<"idle" | "loading" | "ok" | "denied" | "unavailable">("idle")
	const [position, setPosition] = React.useState<{ lat: number; lng: number } | null>(null)
	const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
	const [addressLoading, setAddressLoading] = React.useState(false)
	const [resolvedAddress, setResolvedAddress] = React.useState<string | null>(null)

	React.useEffect(() => {
		onVerifiedChange(false)
	}, [onVerifiedChange])

	function runCheck() {
		if (!globalThis.navigator?.geolocation) {
			setState("unavailable")
			setErrorMessage("This browser does not support geolocation.")
			onVerifiedChange(false)
			return
		}
		setState("loading")
		setErrorMessage(null)
		setResolvedAddress(null)
		globalThis.navigator.geolocation.getCurrentPosition(
			pos => {
				void (async () => {
					const { latitude, longitude } = pos.coords
					const pt = { lat: latitude, lng: longitude }
					setPosition(pt)
					setState("ok")
					onVerifiedChange(true)

					setAddressLoading(true)
					try {
						const addr = await resolveApproximateAddress(pt.lat, pt.lng, apiKey)
						setResolvedAddress(addr)
					} finally {
						setAddressLoading(false)
					}
				})()
			},
			err => {
				const denied = err.code === err.PERMISSION_DENIED
				setState(denied ? "denied" : "unavailable")
				setErrorMessage(err.message || "Unable to read location.")
				onVerifiedChange(false)
			},
			{ enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 }
		)
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">Geolocation verification</CardTitle>
				<CardDescription>
					Share your approximate location before the audio/video session. We show a readable address from your
					coordinates when possible. Optional map preview uses{" "}
					<span className="font-mono">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</span> (Static Maps + Geocoding).
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				<div className="flex flex-wrap gap-2">
					<Button type="button" size="sm" onClick={runCheck} disabled={state === "loading"}>
						{state === "loading" ? "Locating…" : "Verify location"}
					</Button>
					{state !== "idle" && state !== "loading" && (
						<Button
							type="button"
							size="sm"
							variant="outline"
							onClick={() => {
								setState("idle")
								setPosition(null)
								setErrorMessage(null)
								setResolvedAddress(null)
								setAddressLoading(false)
								onVerifiedChange(false)
							}}
						>
							Clear
						</Button>
					)}
				</div>
				{errorMessage && <p className="text-destructive text-sm">{errorMessage}</p>}
				{position && state === "ok" && (
					<div className="space-y-2">
						{addressLoading && (
							<p className="text-muted-foreground text-xs">Resolving approximate address…</p>
						)}
						{!addressLoading && resolvedAddress && (
							<p className="text-muted-foreground text-xs">
								Approximate location: <span className="text-foreground font-medium">{resolvedAddress}</span>
							</p>
						)}
						{!addressLoading && !resolvedAddress && (
							<p className="text-muted-foreground text-xs">
								A street address could not be resolved. Fallback coordinates for your reviewer:{" "}
								<span className="text-foreground font-mono">
									{position.lat.toFixed(5)}, {position.lng.toFixed(5)}
								</span>
							</p>
						)}
						{apiKey?.trim() && (
							<div className="bg-muted w-full max-w-xl overflow-hidden rounded-md border">
								{/* eslint-disable-next-line @next/next/no-img-element -- external Google Static Maps URL */}
								<img
									src={staticMapUrl(position.lat, position.lng, apiKey.trim())}
									alt="Map centered on your reported location"
									className="aspect-[640/280] size-full object-cover"
								/>
							</div>
						)}
					</div>
				)}
			</CardContent>
		</Card>
	)
}
