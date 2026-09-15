"use client"

import { useEffect, useRef } from "react"
import { useParticipants } from "@livekit/components-react"

function participantLooksLikeClient(
	participant: { identity: string; metadata?: string },
	clientUserId: string | null | undefined
): boolean {
	if (clientUserId && participant.identity === clientUserId) return true
	if (!participant.metadata) return false
	try {
		const meta = JSON.parse(participant.metadata) as { role?: string }
		return meta.role === "client"
	} catch {
		return false
	}
}

/**
 * Reports once when the booking client appears in the LiveKit room
 * (by user id identity or token metadata role).
 */
export function ClientJoinPresenceWatcher({
	clientUserId,
	enabled,
	onClientJoined,
}: {
	clientUserId?: string | null
	enabled?: boolean
	onClientJoined: () => void
}) {
	const participants = useParticipants()
	const onClientJoinedRef = useRef(onClientJoined)

	useEffect(() => {
		onClientJoinedRef.current = onClientJoined
	}, [onClientJoined])

	useEffect(() => {
		if (!enabled) return
		const found = participants.some(p => participantLooksLikeClient(p, clientUserId))
		if (found) onClientJoinedRef.current()
	}, [participants, clientUserId, enabled])

	return null
}
