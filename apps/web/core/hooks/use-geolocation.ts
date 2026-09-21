"use client"

import { useCallback, useEffect, useRef, useState } from "react"

export interface GeolocationState {
	position: GeolocationPosition | null
	error: GeolocationPositionError | null
	isLoading: boolean
	clearWatch: () => void
}

/**
 * Acquires location via `getCurrentPosition`, then optionally keeps a `watchPosition`
 * subscription for fresher fixes. Callers should set `enabled=false` until ready —
 * otherwise Chrome shows the permission dialog on mount.
 *
 * Does not clear a successful position when a later watch error arrives (common when
 * high-accuracy GPS briefly fails after a network fix succeeded).
 */
export function useGeolocation(options?: PositionOptions, enabled = true): GeolocationState {
	const [position, setPosition] = useState<GeolocationPosition | null>(null)
	const [error, setError] = useState<GeolocationPositionError | null>(null)

	const watchId = useRef<number | null>(null)
	const hasSucceededRef = useRef(false)
	const optionsRef = useRef(options)
	optionsRef.current = options

	const clearWatch = useCallback(() => {
		if (watchId.current !== null && "geolocation" in navigator) {
			navigator.geolocation.clearWatch(watchId.current)
			watchId.current = null
		}
	}, [])

	useEffect(() => {
		if (!enabled) {
			clearWatch()
			hasSucceededRef.current = false
			queueMicrotask(() => {
				setPosition(null)
				setError(null)
			})
			return
		}

		if (!("geolocation" in navigator)) {
			hasSucceededRef.current = false
			queueMicrotask(() => {
				setError({
					code: 0,
					message: "Geolocation API not supported",
				} as GeolocationPositionError)
			})
			return
		}

		let cancelled = false
		hasSucceededRef.current = false

		queueMicrotask(() => {
			if (cancelled) return
			setPosition(null)
			setError(null)
		})

		const startWatch = () => {
			if (cancelled || watchId.current !== null) return
			watchId.current = navigator.geolocation.watchPosition(
				fresh => {
					if (cancelled) return
					hasSucceededRef.current = true
					setPosition(fresh)
					setError(null)
				},
				() => {
					// Keep the last good fix; transient watch errors are common on laptops.
				},
				optionsRef.current
			)
		}

		const onSuccess = (pos: GeolocationPosition) => {
			if (cancelled) return
			hasSucceededRef.current = true
			setPosition(pos)
			setError(null)
			startWatch()
		}

		const onError = (err: GeolocationPositionError) => {
			if (cancelled || hasSucceededRef.current) return
			setError(err)
			setPosition(null)
		}

		navigator.geolocation.getCurrentPosition(onSuccess, onError, options)

		return () => {
			cancelled = true
			clearWatch()
		}
	}, [options, enabled, clearWatch])

	const isLoading = enabled && position === null && error === null

	return { position, error, isLoading, clearWatch }
}
