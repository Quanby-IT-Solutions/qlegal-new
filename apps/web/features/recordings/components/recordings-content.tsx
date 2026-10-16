"use client"

import { toast } from "sonner"

import type { MeetingRecording } from "@repo/contracts"

import { PageHeader } from "@/core/components/page-header"
import { Card, CardContent } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { SessionRecordingsPanel } from "@/features/appointments/components/meeting/session-recordings-panel"
import { useSessionBootstrapQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	useAllMeetingRecordingsQuery,
	useDeleteMeetingRecordingGlobalMutation,
} from "@/features/recordings/api/recordings.hooks"
import { env } from "@/env"

function RecordingsDescription({ isEnp }: { isEnp: boolean }) {
	return (
		<div className="space-y-3">
			<p>
				Each REN appointment may include continuous video and screen-sharing recording, which is
				automatically saved when the ENP ends the session.
			</p>
			<p>
				{isEnp ? (
					<>
						At the start of the session, the ENP chooses to record the session and informs all
						signers that recording and screen sharing will take place.
					</>
				) : (
					<>
						At the start of the session, the Client/Principal chooses to record the session and
						informs the ENP that recording and screen sharing will take place.
					</>
				)}
			</p>
			<div>
				<p>Qredit Charges</p>
				<ul className="list-disc space-y-1 pl-5">
					<li>+1 Qredit if the client opts in to recording</li>
					<li>+1 Qredit if the ENP opts in to recording</li>
				</ul>
			</div>
			<p>Recording fees are fixed and do not depend on the duration of the recording.</p>
		</div>
	)
}

export function RecordingsContent() {
	const recordingsQ = useAllMeetingRecordingsQuery()
	const recordings = (recordingsQ.data as MeetingRecording[] | undefined) ?? []
	const deleteMutation = useDeleteMeetingRecordingGlobalMutation()
	const sessionBootstrapQ = useSessionBootstrapQuery()
	const isEnp = sessionBootstrapQ.data?.role === "enp"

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
			<PageHeader title="Recordings" description={<RecordingsDescription isEnp={isEnp} />} />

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
