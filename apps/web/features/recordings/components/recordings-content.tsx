"use client"

import { toast } from "sonner"

import type { MeetingRecording } from "@repo/contracts"

import { PageHeader } from "@/core/components/page-header"
import { Card, CardContent } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { SessionRecordingsPanel } from "@/features/appointments/components/meeting/session-recordings-panel"
import {
	useAllMeetingRecordingsQuery,
	useDeleteMeetingRecordingGlobalMutation,
} from "@/features/recordings/api/recordings.hooks"
import { env } from "@/env"

export function RecordingsContent() {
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
			<PageHeader
				title="Recordings"
				description="Each REN appointment can include continuous recording, automatically saved when the ENP ends the session. At the start, all signers are informed by the ENP that video recording and screen sharing will begin. Session Qredits are charged at 1 Qredit per signer, plus 1 Qredit when the client opts into recording and 1 Qredit when the ENP opts into recording. Recording length does not change the fee."
			/>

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
