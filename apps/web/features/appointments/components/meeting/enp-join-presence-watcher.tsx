"use client"

import { useEffect, useRef } from "react"
import { useParticipants } from "@livekit/components-react"

function participantLooksLikeEnp(
	participant: { identity: string; metadata?: string },
	enpUserId: string | null | undefined
): boolean {
	if (enpUserId && participant.identity === enpUserId) return true
	if (!participant.metadata) return false
	try {
		const meta = JSON.parse(participant.metadata) as { role?: string }
		return meta.role === "enp"
	} catch {
		return false
	}
}

/**
 * Reports once when the assigned ENP appears in the LiveKit room
 * (by user id identity or token metadata role).
 */
export function EnpJoinPresenceWatcher({
	enpUserId,
	enabled,
	onEnpJoined,
}: {
	enpUserId?: string | null
	enabled?: boolean
	onEnpJoined: () => void
}) {
	const participants = useParticipants()
	const onEnpJoinedRef = useRef(onEnpJoined)

	useEffect(() => {
		onEnpJoinedRef.current = onEnpJoined
	}, [onEnpJoined])

	useEffect(() => {
		if (!enabled) return
		const found = participants.some(p => participantLooksLikeEnp(p, enpUserId))
		if (found) onEnpJoinedRef.current()
	}, [participants, enpUserId, enabled])

	return null
}
