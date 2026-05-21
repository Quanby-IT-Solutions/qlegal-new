"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ConnectionStateToast, LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react"
import { toast } from "sonner"

import type { Appointment, JoinTokenPayload } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useAppointmentQuery,
	useAppointmentStatusMutation,
	useIssueJoinTokenMutation,
} from "@/features/appointments/api/appointments.hooks"
import { useDocumentSigning } from "@/features/appointments/api/use-document-signing"

import { clearJoinPayload, readJoinPayload, storeJoinPayload } from "../lib/livekit-join-storage"
import { canAccessMeetingLobby, MEETING_ENDED_BY_NOTARY_STORAGE_KEY } from "../lib/meeting-access"
import { PlotConfirmDialog } from "./meeting/dialogs/plot-confirm-dialog"
import { MeetingVideoStage } from "./meeting/meeting-video-stage"
import { SessionChatPanel } from "./meeting/session-chat-panel"
import { SessionDocumentsPanel } from "./meeting/session-documents-panel"
import { SessionParticipantsPanel } from "./meeting/session-participants-panel"

export function AppointmentMeetingContent({ appointmentId }: { appointmentId: string }) {
	const router = useRouter()
	const aptQ = useAppointmentQuery(appointmentId)
	const issueJoin = useIssueJoinTokenMutation()
	const startSession = useAppointmentStatusMutation()
	const [payload, setPayload] = React.useState<JoinTokenPayload | null>(() =>
		readJoinPayload(appointmentId)
	)
	const [error, setError] = React.useState<string | null>(null)
	const endedLocallyRef = React.useRef(false)
	const sessionEndedRef = React.useRef(false)

	const apt = aptQ.data as Appointment | undefined
	const isEnp = payload?.participantRole === "enp"
	const documentSigning = useDocumentSigning(appointmentId, isEnp)
	const plotDialogOpen = Boolean(documentSigning.plotConfirmDocumentId)

	React.useEffect(() => {
		const off = subscribeQlegalEvent("appointments:updated", p => {
			if (p.appointmentId !== appointmentId || p.status !== "ended") return
			if (endedLocallyRef.current) {
				endedLocallyRef.current = false
				return
			}
			sessionEndedRef.current = true
			try {
				sessionStorage.setItem(MEETING_ENDED_BY_NOTARY_STORAGE_KEY, "1")
			} catch {
				/* ignore quota / private mode */
			}
			clearJoinPayload(appointmentId)
			router.replace("/appointments" as Route)
		})
		return () => off()
	}, [appointmentId, router])

	const preparedRef = React.useRef(false)
	React.useEffect(() => {
		preparedRef.current = false
	}, [appointmentId])

	React.useEffect(() => {
		let cancelled = false

		const cached = readJoinPayload(appointmentId)
		if (cached) {
			setPayload(cached)
			return undefined
		}

		if (!apt || !canAccessMeetingLobby(apt)) return undefined

		if (preparedRef.current) return undefined
		preparedRef.current = true
		;(async () => {
			try {
				setError(null)
				if (apt.status === "confirmed") {
					await startSession.mutateAsync({ id: appointmentId, status: "in_session" })
				}
				const join = (await issueJoin.mutateAsync(appointmentId)) as JoinTokenPayload
				if (cancelled) return
				storeJoinPayload(appointmentId, join)
				setPayload(join)
			} catch (e) {
				preparedRef.current = false
				if (!cancelled) {
					setError(
						getOrpcMutationErrorMessage(
							e,
							"Could not prepare the meeting connection. Confirm LiveKit env on the API, identity checks, then use the lobby again."
						)
					)
				}
			}
		})()

		return () => {
			cancelled = true
		}
		// We intentionally key off appointment identity/status only.
		// Mutation objects can be unstable between renders and trigger update loops.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [appointmentId, apt?.id, apt?.status])

	function onLeave() {
		clearJoinPayload(appointmentId)
		router.push("/appointments" as Route)
	}

	function onDisconnected() {
		if (sessionEndedRef.current) return
		onLeave()
	}

	async function onEndSessionForEnp() {
		endedLocallyRef.current = true
		sessionEndedRef.current = true
		try {
			await startSession.mutateAsync({ id: appointmentId, status: "ended" })
			toast.success(
				"Meeting ended. Fully signed instruments are added to your notarial registry in signing order, with notarized PDFs from DocOnChain when available."
			)
			clearJoinPayload(appointmentId)
			router.replace("/appointments" as Route)
		} catch (e) {
			endedLocallyRef.current = false
			sessionEndedRef.current = false
			toast.error(getOrpcMutationErrorMessage(e, "Could not end the meeting."))
		}
	}

	if (aptQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading meeting…</p>
	}
	if (aptQ.isError || !apt) {
		return (
			<div className="space-y-4">
				<p className="text-destructive text-sm">We could not load this appointment.</p>
				<Link href={"/appointments" as Route} className={buttonVariants({ variant: "outline" })}>
					Back
				</Link>
			</div>
		)
	}
	if (!canAccessMeetingLobby(apt)) {
		return (
			<div className="space-y-4">
				<p className="text-muted-foreground text-sm">
					This meeting link is not active for the current time window.
				</p>
				<Link href={"/appointments" as Route} className={buttonVariants({ variant: "outline" })}>
					Back
				</Link>
			</div>
		)
	}
	if (
		(!payload?.token || !payload.livekitUrl?.trim()) &&
		(issueJoin.isPending || startSession.isPending)
	) {
		return <p className="text-muted-foreground text-sm">Connecting…</p>
	}
	if (error || !payload?.token || !payload.livekitUrl?.trim()) {
		return (
			<div className="max-w-xl space-y-4">
				<p className="text-destructive text-sm">
					{error ?? "Missing join credentials. Use the lobby page first."}
				</p>
				<p className="text-muted-foreground text-xs">
					Tips: set <span className="font-mono">LIVEKIT_URL</span>,{" "}
					<span className="font-mono">LIVEKIT_API_KEY</span>, and{" "}
					<span className="font-mono">LIVEKIT_API_SECRET</span> on the backend. For local dev
					without Hyperverge / ENP IDV gates, try{" "}
					<span className="font-mono">SESSION_DEV_RELAX_IDENTITY=true</span> (development only).
				</p>
				<Link
					href={`/appointments/${appointmentId}/lobby` as Route}
					className={buttonVariants({ variant: "outline" })}
				>
					Open lobby
				</Link>
			</div>
		)
	}

	const roleLabel = payload.participantRole === "enp" ? "ENP" : "Client"

	return (
		<div className="mx-[calc(50%-50vw)] w-screen max-w-[100vw] min-w-0 shrink-0 overflow-x-hidden px-4 pb-6 sm:px-6 lg:px-8">
			<div className="flex flex-col gap-4">
				<div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
					<div className="flex min-w-0 flex-wrap items-center gap-3">
						<Link
							href={"/appointments" as Route}
							className={cn(
								buttonVariants({ variant: "ghost", size: "sm" }),
								"-ms-2 inline-flex shrink-0"
							)}
							title="Return to appointments list"
						>
							← Appointments
						</Link>
						<div className="min-w-0">
							<h1 className="truncate text-sm font-semibold">Live session</h1>
							<p className="text-muted-foreground truncate text-xs">{apt.title}</p>
						</div>
						<Badge variant="secondary">{roleLabel}</Badge>
						<span className="text-muted-foreground truncate text-xs" title={payload.displayName}>
							{payload.displayName}
						</span>
					</div>
					<div className="flex shrink-0 flex-wrap items-center gap-2">
						{isEnp ? (
							<Button
								variant="destructive"
								size="sm"
								disabled={startSession.isPending}
								onClick={() => void onEndSessionForEnp()}
								title="End the meeting for everyone and register completed acts"
							>
								End session
							</Button>
						) : null}
						<Button
							variant="outline"
							size="sm"
							onClick={onLeave}
							title="Leave and clear join credentials"
						>
							Leave meeting
						</Button>
					</div>
				</div>

				<p className="text-muted-foreground text-xs">
					Camera/mic/screen and in-room controls use the LiveKit bar (tooltips appear on hover).
					Session chat below is persisted on the server.
				</p>

				<div className="ring-border bg-background h-[min(85vh,calc(100vh-10rem))] min-h-[380px] min-w-0 overflow-hidden rounded-xl border shadow-md lg:min-h-[420px]">
					<LiveKitRoom
						data-lk-theme="default"
						serverUrl={payload.livekitUrl}
						token={payload.token}
						connect
						audio
						video
						onDisconnected={onDisconnected}
						onError={e => setError(getOrpcMutationErrorMessage(e, "Meeting connection error."))}
						className="flex h-full min-h-0 min-w-0 flex-col [&_.lk-connection-state]:z-50"
					>
						<ConnectionStateToast />
						<RoomAudioRenderer />
						<div className="flex min-h-0 min-w-0 flex-1 flex-col gap-0 overflow-x-hidden lg:flex-row">
							<div className="[&_.lk-control-bar]:bg-background/95 [&_.lk-track-toggle]:border-border [&_.lk-track-toggle]:bg-background relative min-h-[320px] max-w-full min-w-0 flex-1 overflow-x-hidden lg:min-h-0 [&_.lk-chat-toggle]:rounded-md [&_.lk-chat-toggle]:text-xs [&_.lk-control-bar]:max-w-full [&_.lk-control-bar]:gap-1 [&_.lk-control-bar]:py-2 [&_.lk-track-toggle]:rounded-md">
								<div className="pointer-events-none absolute inset-x-3 top-2 z-[1] flex gap-2 text-[10px] text-white/70">
									<span title="Camera and screen share in a single grid">Conference view</span>
								</div>
								<MeetingVideoStage />
							</div>
							<div className="border-border flex h-full min-h-0 w-full shrink-0 flex-col overflow-hidden border-t px-3 py-3 lg:w-[22rem] lg:border-t-0 lg:border-l xl:w-[23rem]">
								<Tabs defaultValue="participants" className="flex min-h-0 flex-1 flex-col gap-2">
									<TabsList className="grid h-auto w-full shrink-0 grid-cols-3 gap-1 p-1">
										<TabsTrigger value="participants" className="text-xs">
											Participants
										</TabsTrigger>
										<TabsTrigger value="chat" className="text-xs">
											Chat
										</TabsTrigger>
										<TabsTrigger value="docs" className="text-xs">
											Docs
										</TabsTrigger>
									</TabsList>
									<TabsContent
										value="participants"
										className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1 pt-0.5 pb-2"
									>
										<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain">
											<SessionParticipantsPanel selfDisplayName={payload.displayName} />
										</div>
									</TabsContent>
									<TabsContent
										value="chat"
										className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1 pt-0.5 pb-2"
									>
										<SessionChatPanel
											sessionRoomId={payload.sessionRoomId}
											selfDisplayHint={payload.displayName}
										/>
									</TabsContent>
									<TabsContent
										value="docs"
										className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1 pt-0.5 pb-2"
									>
										<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain">
											<SessionDocumentsPanel
												appointmentId={appointmentId}
												isEnp={isEnp}
												documentSigning={documentSigning}
											/>
										</div>
									</TabsContent>
								</Tabs>
							</div>
						</div>
					</LiveKitRoom>
				</div>
			</div>

			<PlotConfirmDialog
				open={plotDialogOpen}
				onOpenChange={open => {
					if (!open && !documentSigning.isConfirmingPlot) {
						documentSigning.setPlotConfirmDocumentId(null)
					}
				}}
				documentName={documentSigning.plotConfirmDocumentName}
				isConfirming={documentSigning.isConfirmingPlot}
				onConfirm={() => void documentSigning.handleConfirmPlotDone()}
			/>
		</div>
	)
}
