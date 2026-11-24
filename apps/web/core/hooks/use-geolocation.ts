"use client"

import { useCallback, useEffect, useRef, useState } from "react"

export interface GeolocationAcquisitionOptions extends PositionOptions {
	targetAccuracyMeters?: number
	acquisitionTimeoutMs?: number
	cycle?: number
}

export interface GeolocationAcquisitionState {
	position: GeolocationPosition | null
	bestPosition: GeolocationPosition | null
	error: GeolocationPositionError | null
	isLoading: boolean
	isTimedOut: boolean
	clearWatch: () => void
}

/**
 * Acquires location via `watchPosition` so browsers can refine an initial low-accuracy
 * fix without forcing users to toggle device radios. Callers should set `enabled=false`
 * until ready — otherwise Chrome shows the permission dialog on mount.
 *
 * Does not clear a successful position when a later watch error arrives (common when
 * high-accuracy GPS briefly fails after a network fix succeeded).
 */
export function useGeolocation(
	options?: GeolocationAcquisitionOptions,
	enabled = true
): GeolocationAcquisitionState {
	const {
		acquisitionTimeoutMs,
		cycle,
		enableHighAccuracy,
		maximumAge,
		timeout,
		targetAccuracyMeters,
	} = options ?? {}
	const [position, setPosition] = useState<GeolocationPosition | null>(null)
	const [bestPosition, setBestPosition] = useState<GeolocationPosition | null>(null)
	const [error, setError] = useState<GeolocationPositionError | null>(null)
	const [isTimedOut, setIsTimedOut] = useState(false)

	const watchId = useRef<number | null>(null)
	const hasSucceededRef = useRef(false)
	const timeoutId = useRef<ReturnType<typeof setTimeout> | null>(null)
	const optionsRef = useRef(options)
	// eslint-disable-next-line react-hooks/refs
	optionsRef.current = options

	const clearTimeoutRef = useCallback(() => {
		if (timeoutId.current !== null) {
			clearTimeout(timeoutId.current)
			timeoutId.current = null
		}
	}, [])

	const clearWatch = useCallback(() => {
		if (watchId.current !== null && "geolocation" in navigator) {
			navigator.geolocation.clearWatch(watchId.current)
			watchId.current = null
		}
	}, [])

	useEffect(() => {
		if (!enabled) {
			clearWatch()
			clearTimeoutRef()
			hasSucceededRef.current = false
			queueMicrotask(() => {
				setPosition(null)
				setBestPosition(null)
				setError(null)
				setIsTimedOut(false)
			})
			return
		}

		if (!("geolocation" in navigator)) {
			hasSucceededRef.current = false
			queueMicrotask(() => {
				setPosition(null)
				setBestPosition(null)
				setIsTimedOut(false)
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
			setBestPosition(null)
			setError(null)
			setIsTimedOut(false)
		})

		if (acquisitionTimeoutMs !== undefined) {
			timeoutId.current = setTimeout(() => {
				if (cancelled) return
				setIsTimedOut(true)
			}, acquisitionTimeoutMs)
		}

		watchId.current = navigator.geolocation.watchPosition(
			fresh => {
				if (cancelled) return
				hasSucceededRef.current = true
				setPosition(fresh)
				setBestPosition(current =>
					!current || fresh.coords.accuracy < current.coords.accuracy ? fresh : current
				)
				if (targetAccuracyMeters !== undefined && fresh.coords.accuracy <= targetAccuracyMeters) {
					clearTimeoutRef()
				}
				setError(null)
			},
			err => {
				if (cancelled || hasSucceededRef.current) return
				setError(err)
				setPosition(null)
			},
			optionsRef.current
		)

		return () => {
			cancelled = true
			clearTimeoutRef()
			clearWatch()
		}
	}, [
		acquisitionTimeoutMs,
		cycle,
		enableHighAccuracy,
		maximumAge,
		targetAccuracyMeters,
		timeout,
		enabled,
		clearWatch,
		clearTimeoutRef,
	])

	const isLoading = enabled && position === null && error === null && !isTimedOut

	return { position, bestPosition, error, isLoading, isTimedOut, clearWatch }
}
