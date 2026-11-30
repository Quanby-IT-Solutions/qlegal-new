"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ControlBar, GridLayout, ParticipantTile, useTracks } from "@livekit/components-react"
import { Track } from "livekit-client"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { LiveKitRoomBoundary } from "@/features/appointments/components/meeting/livekit-room-boundary"

import { useJoinInspectionMeetingQuery } from "../api/notarial-record-requests.hooks"

function InspectionStage() {
	const tracks = useTracks(
		[
			{ source: Track.Source.Camera, withPlaceholder: true },
			{ source: Track.Source.ScreenShare, withPlaceholder: false },
		],
		{ onlySubscribed: false }
	)
	return (
		<div data-lk-theme="default" className="flex h-full min-h-0 flex-col bg-black">
			<GridLayout tracks={tracks} className="min-h-0 flex-1">
				<ParticipantTile />
			</GridLayout>
			<ControlBar controls={{ chat: false, leave: true }} />
		</div>
	)
}

/**
 * RON-157: the built-in video room for a virtual inspection. Only the requesting principal and
 * the originating ENP get a token (the server checks); no liveness or ID check.
 */
export function InspectionMeetingRoom({ id }: { id: string }) {
	const router = useRouter()
	const join = useJoinInspectionMeetingQuery(id)
	const [error, setError] = React.useState<string | null>(null)
	const back = `/notarized/requests/${id}`

	if (join.isPending) {
		return (
			<div className="flex items-center gap-2 text-sm">
				<Spinner className="size-4" /> Joining the inspection room…
			</div>
		)
	}
	if (join.isError || !join.data) {
		return (
			<div className="space-y-3">
				<p className="text-destructive text-sm" role="alert">
					{getOrpcMutationErrorMessage(join.error, "You cannot join this inspection right now.")}
				</p>
				<Button size="sm" variant="outline" nativeButton={false} render={<Link href={back} />}>
					Back to the request
				</Button>
			</div>
		)
	}

	const payload = join.data
	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center gap-2 text-sm">
				<span className="font-semibold">Virtual inspection</span>
				<Badge variant="secondary">{payload.participantRole === "enp" ? "ENP" : "Requesting party"}</Badge>
				<span className="text-muted-foreground text-xs">{payload.displayName}</span>
				<Button
					size="sm"
					variant="ghost"
					className="ml-auto"
					nativeButton={false}
					render={<Link href={back} />}
				>
					Back to the request
				</Button>
			</div>
			<p className="text-muted-foreground text-xs">
				Only you and the other party can join this room. Access is limited to the approved ENB
				entry. Photos, screenshots, recording or copying are not allowed unless the notary
				authorizes them.
			</p>
			{error ? (
				<p className="text-destructive text-xs" role="alert">
					{error}
				</p>
			) : null}
			<div className="h-[min(75vh,calc(100vh-14rem))] min-h-[420px] overflow-hidden rounded-xl border">
				<LiveKitRoomBoundary
					serverUrl={payload.livekitUrl}
					token={payload.token}
					className="flex h-full min-h-0 flex-col"
					onDisconnected={() => router.push(back)}
					onError={e => setError(getOrpcMutationErrorMessage(e, "Video connection error."))}
				>
					<InspectionStage />
				</LiveKitRoomBoundary>
			</div>
		</div>
	)
}

/** RON-157: the Join button on the request page (virtual inspections only). */
export function InspectionMeetingJoinButton({
	requestId,
	method,
}: {
	requestId: string
	method: string | null | undefined
}) {
	if (method !== "virtual") return null
	return (
		<Button
			size="sm"
			nativeButton={false}
			render={<Link href={`/notarized/requests/${requestId}/meeting`} />}
		>
			Join video inspection
		</Button>
	)
}