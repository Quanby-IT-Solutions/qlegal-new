"use client"

import { toast } from "sonner"

import type { MeetingRecording, UserProfile } from "@repo/contracts"

import { PageHeader } from "@/core/components/page-header"
import { Card, CardContent } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { SessionRecordingsPanel } from "@/features/appointments/components/meeting/session-recordings-panel"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	useAllMeetingRecordingsQuery,
	useDeleteMeetingRecordingGlobalMutation,
} from "@/features/recordings/api/recordings.hooks"
import { env } from "@/env"

export function RecordingsContent() {
	const profileQ = useAuthProfileMeQuery()
	// Who starts a recording, and who they tell, depends on which side of the session you are
	// on — the page is otherwise the same for both.
	const isEnp = (profileQ.data as UserProfile | undefined)?.role === "enp"
	const recordingsQ = useAllMeetingRecordingsQuery()
	const recordings = (recordingsQ.data as MeetingRecording[] | undefined) ?? []
	const deleteMutation = useDeleteMeetingRecordingGlobalMutation()

	function handleDeleteRecording(recording: MeetingRecording) {
		void deleteMutation
			.mutateAsync({ appointmentId: recording.appointmentId, fileObjectId: recording.fileObjectId })
			.then(
				() => toast.success("Recording deleted."),
				e => toast.error(getOrpcMutationErrorMessage(e, "Could not delete recording."))
			)
	}

	return (
		<div className="mx-auto w-full max-w-5xl space-y-6">
			<PageHeader title="Recordings" />

			{/*
			 * Two things an ENP needs before a session, not one paragraph to scan.
			 *
			 * What a recording is and when it starts is one answer; what it costs is another,
			 * and the charges are the part people come back to check. `PageHeader` takes a
			 * single string, so the explanation sits beneath it.
			 */}
			<div className="text-muted-foreground space-y-4 text-sm leading-relaxed">
				<div className="space-y-2">
					<p>
						Each REN appointment may include continuous video and screen-sharing recording, which is
						automatically saved when the ENP ends the session.
					</p>
					<p>
						{isEnp
							? "At the start of the session, the ENP chooses to record the session and informs all signers that recording and screen sharing will take place."
							: "At the start of the session, the Client/Principal chooses to record the session and informs the ENP that recording and screen sharing will take place."}
					</p>
				</div>

				<section aria-labelledby="recording-qredit-charges" className="space-y-1.5">
					<h2 id="recording-qredit-charges" className="text-foreground text-sm font-semibold">
						Qredit Charges
					</h2>
					<ul className="list-disc space-y-1 pl-5">
						<li>+1 Qredit if the client opts in to recording</li>
						<li>+1 Qredit if the ENP opts in to recording</li>
					</ul>
					<p>Recording fees are fixed and do not depend on the duration of the recording.</p>
				</section>
			</div>

			{recordingsQ.isLoading ? (
				<RecordingsSkeleton />
			) : recordingsQ.isError ? (
				<Card className="shadow-sm">
					<CardContent className="text-destructive px-4 py-6 text-sm leading-relaxed">
						Could not load recordings.{" "}
						{recordingsQ.error instanceof Error ? recordingsQ.error.message : "Please try again."}
					</CardContent>
				</Card>
			) : (
				<SessionRecordingsPanel
					variant="library"
					showHeader={false}
					recordings={recordings}
					getRecordingHref={fileObjectId =>
						`${env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")}/v1/files/${encodeURIComponent(
							fileObjectId
						)}`
					}
					onDeleteRecording={fileObjectId => {
						const target = recordings.find(r => r.fileObjectId === fileObjectId)
						if (!target) return
						handleDeleteRecording(target)
					}}
					isDeletingRecording={fileObjectId =>
						deleteMutation.isPending && deleteMutation.variables?.fileObjectId === fileObjectId
					}
				/>
			)}
		</div>
	)
}

function RecordingsSkeleton() {
	return (
		<div className="space-y-3 pb-1" aria-busy="true" aria-live="polite">
			<span className="sr-only">Loading recordings…</span>
			{Array.from({ length: 4 }, (_, index) => (
				<Card key={index} className="shadow-sm">
					<CardContent className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
						<div className="min-w-0 flex-1 space-y-2">
							<Skeleton className="h-4 w-64 max-w-full" />
							<Skeleton className="h-3 w-44 max-w-full" />
							<Skeleton className="h-3 w-80 max-w-full" />
						</div>
						<div className="flex shrink-0 flex-wrap gap-2">
							<Skeleton className="h-8 w-16 rounded-md" />
							<Skeleton className="h-8 w-24 rounded-md" />
							<Skeleton className="h-8 w-20 rounded-md" />
						</div>
					</CardContent>
				</Card>
			))}
		</div>
	)
}
