"use client"

import { useEffect, useMemo, useState } from "react"

interface WebrtcLeakDetectionState {
	isLeaking: boolean
	leakedIps: string[]
	expectedIp: string | null
	isLoading: boolean
}

interface ScanResult {
	ips: string[]
	complete: boolean
	forIp: string
}

/**
 * RFC1918 + loopback ranges. We exclude these from the leak comparison so a
 * router-issued private address never trips the dialog.
 */
function isPrivateIpv4(ip: string): boolean {
	const octets = ip.split(".")
	if (octets.length !== 4) return true

	const a = Number(octets[0])
	const b = Number(octets[1])
	if (!Number.isFinite(a) || !Number.isFinite(b)) return true

	return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)
}

/**
 * Opens a short-lived `RTCPeerConnection` against Google's STUN server and
 * scans ICE candidate strings for IPv4 addresses. Any public IPv4 that doesn't
 * match the server-reported `expectedIp` is treated as a leak (typical with
 * VPNs that bypass WebRTC on default browser settings).
 *
 * IPv6 is intentionally not checked — quanby-legal also ships v4-only and
 * adding v6 produces noisy false positives on dual-stack networks.
 */
export function useWebrtcLeakDetection(expectedIp: string | null): WebrtcLeakDetectionState {
	const [scanResult, setScanResult] = useState<ScanResult | null>(null)

	useEffect(() => {
		if (!expectedIp) return

		if (typeof window === "undefined" || typeof RTCPeerConnection === "undefined") {
			queueMicrotask(() => {
				setScanResult({ ips: [], complete: true, forIp: expectedIp })
			})
			return
		}

		const discoveredIps = new Set<string>()
		const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] })
		const ipv4Regex = /candidate:.*\s((?:\d{1,3}\.){3}\d{1,3})\s/i

		const stop = () => {
			setScanResult({ ips: Array.from(discoveredIps), complete: true, forIp: expectedIp })
			pc.close()
		}

		pc.onicecandidate = event => {
			const candidate = event.candidate?.candidate
			if (!candidate) return

			const match = candidate.match(ipv4Regex)
			if (match?.[1]) discoveredIps.add(match[1])
		}

		const timeoutId = window.setTimeout(stop, 3000)

		void (async () => {
			try {
				pc.createDataChannel("leak-check")
				const offer = await pc.createOffer()
				await pc.setLocalDescription(offer)
			} catch {
				window.clearTimeout(timeoutId)
				stop()
			}
		})()

		return () => {
			window.clearTimeout(timeoutId)
			pc.close()
		}
	}, [expectedIp])

	// Treat the scan as still loading until we receive a result for this specific
	// expectedIp — that way a stale result from a previous IP doesn't unblock the
	// lobby. Derived state avoids setState-in-effect rule violations.
	const isLoading =
		expectedIp !== null && (scanResult === null || scanResult.forIp !== expectedIp)

	const leakedIps = useMemo(() => {
		if (!scanResult || scanResult.forIp !== expectedIp) return []
		return scanResult.ips
	}, [expectedIp, scanResult])

	const isLeaking = useMemo(() => {
		if (!expectedIp || leakedIps.length === 0) return false

		const publicIps = leakedIps.filter(ip => !isPrivateIpv4(ip))
		if (publicIps.length === 0) return false

		return !publicIps.includes(expectedIp)
	}, [expectedIp, leakedIps])

	return { isLeaking, leakedIps, expectedIp, isLoading }
}
