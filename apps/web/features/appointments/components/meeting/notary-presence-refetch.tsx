"use client"

import { useEffect, useRef } from "react"
import { useMaybeRoomContext, useParticipants } from "@livekit/components-react"

import { useRefetchMeetingSigners } from "@/features/appointments/api/meeting.hooks"

function participantIsEnp(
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
 * Other signers: re-read the meeting's signers lists whenever the ENP connects to or
 * leaves the LiveKit room, so "Waiting for the notary to join" clears as soon as the
 * ENP's tile appears. The server still decides; this only triggers the re-read.
 */
export function NotaryPresenceRefetch({
	meetingId,
	enpUserId,
}: {
	meetingId: string | undefined
	enpUserId?: string | null
}) {
	const room = useMaybeRoomContext()
	if (!room) return null
	return <NotaryPresenceRefetchLive meetingId={meetingId} enpUserId={enpUserId} />
}

function NotaryPresenceRefetchLive({
	meetingId,
	enpUserId,
}: {
	meetingId: string | undefined
	enpUserId?: string | null
}) {
	const participants = useParticipants()
	const refetchSigners = useRefetchMeetingSigners(meetingId)
	const enpConnected = participants.some(p => participantIsEnp(p, enpUserId))
	const previous = useRef<boolean | null>(null)

	useEffect(() => {
		if (previous.current === null) {
			previous.current = enpConnected
			if (!enpConnected) return
		} else if (previous.current === enpConnected) {
			return
		}
		previous.current = enpConnected
		refetchSigners()
	}, [enpConnected, refetchSigners])

	return null
}