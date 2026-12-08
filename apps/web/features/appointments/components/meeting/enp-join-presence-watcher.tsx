"use client"

import { useEffect, useRef } from "react"
import { useParticipants } from "@livekit/components-react"

import { participantLooksLikeEnp } from "./participant-role"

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
