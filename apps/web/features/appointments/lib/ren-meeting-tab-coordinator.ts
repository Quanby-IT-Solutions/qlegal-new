"use client"

import * as React from "react"

const LEASE_TTL_MS = 30_000
const HEARTBEAT_MS = 8_000

export type RenMeetingTabLease = {
	tabId: string
	updatedAt: number
}

export function getRenMeetingTabStorageKey(
	userId: string,
	appointmentId: string,
	role: string
): string {
	return `qlegal:ren-meeting-tab:${encodeURIComponent(userId)}:${encodeURIComponent(appointmentId)}:${encodeURIComponent(role)}`
}

export function isFreshRenMeetingTabLease(
	lease: RenMeetingTabLease | null,
	now = Date.now(),
	currentTabId?: string
): boolean {
	return Boolean(
		lease &&
		lease.tabId !== currentTabId &&
		Number.isFinite(lease.updatedAt) &&
		now - lease.updatedAt >= 0 &&
		now - lease.updatedAt < LEASE_TTL_MS
	)
}

export function shouldShowRenMeetingTabConflict(
	lease: RenMeetingTabLease | null,
	now: number,
	currentTabId: string
): boolean {
	return isFreshRenMeetingTabLease(lease, now, currentTabId)
}

function createTabId(): string {
	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
		return crypto.randomUUID()
	}
	return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function readLease(key: string): RenMeetingTabLease | null {
	try {
		const raw = window.localStorage.getItem(key)
		if (!raw) return null
		const parsed = JSON.parse(raw) as Partial<RenMeetingTabLease>
		if (typeof parsed.tabId !== "string" || typeof parsed.updatedAt !== "number") return null
		return { tabId: parsed.tabId, updatedAt: parsed.updatedAt }
	} catch {
		return null
	}
}

function writeLease(key: string, lease: RenMeetingTabLease) {
	try {
		window.localStorage.setItem(key, JSON.stringify(lease))
	} catch {
		/* Private browsing and storage quotas should not block the meeting. */
	}
}

function removeLease(key: string, tabId: string) {
	const lease = readLease(key)
	if (lease?.tabId !== tabId) return
	try {
		window.localStorage.removeItem(key)
	} catch {
		/* Ignore storage cleanup failures. */
	}
}

type CoordinatorStatus = "checking" | "available" | "owned" | "conflict" | "taking-over"

export function useRenMeetingTabCoordinator({
	userId,
	appointmentId,
	role,
	enabled = true,
	onTakeoverRequested,
}: {
	userId?: string | null
	appointmentId: string
	role?: string | null
	enabled?: boolean
	onTakeoverRequested?: () => void
}) {
	const tabIdRef = React.useRef<string>(createTabId())
	const channelRef = React.useRef<BroadcastChannel | null>(null)
	const onTakeoverRequestedRef = React.useRef(onTakeoverRequested)
	const statusRef = React.useRef<CoordinatorStatus>("checking")
	const [status, setStatus] = React.useState<CoordinatorStatus>("checking")
	const [conflictingTabId, setConflictingTabId] = React.useState<string | null>(null)

	React.useEffect(() => {
		onTakeoverRequestedRef.current = onTakeoverRequested
	}, [onTakeoverRequested])
	React.useEffect(() => {
		statusRef.current = status
	}, [status])

	const key = userId && role ? getRenMeetingTabStorageKey(userId, appointmentId, role) : null

	React.useEffect(() => {
		if (!enabled || !key || typeof window === "undefined") {
			setStatus("available")
			setConflictingTabId(null)
			return undefined
		}

		const tabId = tabIdRef.current
		const channelName = `${key}:channel`
		const messageKey = `${key}:message`
		const inspect = () => {
			const lease = readLease(key)
			if (shouldShowRenMeetingTabConflict(lease, Date.now(), tabId)) {
				setConflictingTabId(lease?.tabId ?? null)
				setStatus(current => (current === "owned" ? current : "conflict"))
			} else if (statusRef.current !== "owned" && statusRef.current !== "taking-over") {
				setConflictingTabId(null)
				setStatus("available")
			}
		}

		const handleMessage = (
			event: Pick<MessageEvent<{ type?: string; tabId?: string }>, "data">
		) => {
			if (event.data?.tabId === tabId) return
			if (event.data?.type === "active") inspect()
			if (event.data?.type === "released") inspect()
			if (event.data?.type === "takeover") {
				removeLease(key, tabId)
				sendMessage({ type: "released", tabId })
				setStatus("available")
				setConflictingTabId(null)
				onTakeoverRequestedRef.current?.()
			}
		}
		const sendMessage = (message: { type: string; tabId: string }) => {
			channelRef.current?.postMessage(message)
			try {
				window.localStorage.setItem(messageKey, JSON.stringify({ ...message, sentAt: Date.now() }))
			} catch {
				/* BroadcastChannel remains available when storage is blocked. */
			}
		}

		if (typeof window.BroadcastChannel === "function") {
			const channel = new window.BroadcastChannel(channelName)
			channel.addEventListener("message", handleMessage)
			channelRef.current = channel
			sendMessage({ type: "active", tabId })
		}

		inspect()
		const storageListener = (event: StorageEvent) => {
			if (event.key === key) inspect()
			if (event.key === messageKey && event.newValue) {
				try {
					handleMessage({ data: JSON.parse(event.newValue) })
				} catch {
					/* Ignore malformed cross-tab messages. */
				}
			}
		}
		window.addEventListener("storage", storageListener)
		const interval = window.setInterval(() => {
			if (statusRef.current === "owned") {
				writeLease(key, { tabId, updatedAt: Date.now() })
				sendMessage({ type: "active", tabId })
			} else {
				inspect()
			}
		}, HEARTBEAT_MS)

		return () => {
			window.clearInterval(interval)
			window.removeEventListener("storage", storageListener)
			channelRef.current?.removeEventListener("message", handleMessage)
			channelRef.current?.close()
			channelRef.current = null
			removeLease(key, tabId)
		}
		// Status is intentionally read by the heartbeat; this effect is reset only per meeting identity.
	}, [appointmentId, enabled, key, userId])

	const claim = React.useCallback(() => {
		if (!key) return true
		const tabId = tabIdRef.current
		const lease = readLease(key)
		if (shouldShowRenMeetingTabConflict(lease, Date.now(), tabId)) {
			setConflictingTabId(lease?.tabId ?? null)
			setStatus("conflict")
			return false
		}
		writeLease(key, { tabId, updatedAt: Date.now() })
		channelRef.current?.postMessage({ type: "active", tabId })
		setStatus("owned")
		return true
	}, [key])

	const takeOver = React.useCallback(() => {
		if (!key) return
		setStatus("taking-over")
		const message = { type: "takeover", tabId: tabIdRef.current }
		channelRef.current?.postMessage(message)
		try {
			window.localStorage.setItem(
				`${key}:message`,
				JSON.stringify({ ...message, sentAt: Date.now() })
			)
		} catch {
			/* The LiveKit identity check remains the final fallback. */
		}
		window.setTimeout(() => {
			writeLease(key, { tabId: tabIdRef.current, updatedAt: Date.now() })
			setConflictingTabId(null)
			setStatus("owned")
		}, 500)
	}, [key])

	return {
		claim,
		conflictingTabId,
		status,
		takeOver,
	}
}
