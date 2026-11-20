"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"

import type {
	ListMeetingDocumentSignersResult,
	PresenceStatusResult,
	QuicksignProject,
	SigningScope,
} from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { authClient } from "@/services/better-auth/auth-client"
import { useListMeetingDocumentSignersQuery } from "@/features/appointments/api/meeting.hooks"
import { usePresenceStatusQuery } from "@/features/appointments/api/session-presence.hooks"
import { IenPresenceGate } from "@/features/appointments/components/ien-presence-gate"
import { waitingForSignersText } from "@/features/appointments/components/meeting/document/signing-turn"
import { useQuicksignProjectQuery } from "@/features/quicksign/api/quicksign.hooks"
import {
	EnpSigningTermsCard,
	ienEnpSigningSteps,
} from "@/features/quicksign/components/ien-enp-signing-dialog"
import { enpPresenceSatisfied } from "@/features/quicksign/lib/ien-enp-signing-steps"

import { returnToMeetingSession } from "../lib/qsign-work-tab"
import { isQsignSigningProvider } from "../lib/signing-ui-data-source"
import {
	QsignSignerCeremony,
	type CeremonyBeforeSign,
	type QsignCeremonySigner,
} from "./qsign-signer-ceremony"

type CeremonySource = "meeting" | "quicksign"

function EnpSigningStepGuide({ presenceDone }: { presenceDone: boolean }) {
	return (
		<ol
			aria-label="How to sign as ENP"
			className="text-muted-foreground mt-1 hidden flex-wrap gap-x-4 gap-y-1 text-xs sm:flex"
		>
			{ienEnpSigningSteps().map((step, index) => (
				<li
					key={step}
					aria-current={(presenceDone ? index === 1 : index === 0) ? "step" : undefined}
					className="flex items-center gap-1.5"
				>
					<span className="bg-primary/10 text-primary flex size-5 items-center justify-center rounded-full text-[0.6875rem] font-semibold">
						{index === 0 && presenceDone ? "✓" : index + 1}
					</span>
					{step}
				</li>
			))}
		</ol>
	)
}

function sessionReturnHref(appointmentId: string | null, documentId: string): string {
	if (!appointmentId) return "/ien-session"
	const params = new URLSearchParams({ appointmentId, documentFileId: documentId })
	return `/ien-session?${params.toString()}`
}

export function IenEnpQsignSigningPage() {
	const searchParams = useSearchParams()
	const source = searchParams.get("scope") as CeremonySource | null
	const appointmentId = searchParams.get("appointmentId")?.trim() || null
	const projectId = searchParams.get("projectId")?.trim() || null
	const documentId = searchParams.get("documentFileId")?.trim() || ""
	const sessionId = searchParams.get("sessionId")?.trim() || appointmentId || projectId || ""
	const documentTitle = searchParams.get("documentTitle")?.trim() || "IEN document"
	const { data: session, isPending: sessionPending } = authClient.useSession()
	const userId = session?.user?.id
	const meetingScope = source === "meeting" && Boolean(appointmentId && documentId)
	const quicksignScope = source === "quicksign" && Boolean(projectId)
	const meetingSignersQ = useListMeetingDocumentSignersQuery(
		meetingScope ? (appointmentId ?? undefined) : undefined,
		meetingScope ? documentId : undefined,
		{ pollWhileSigning: true, pollNotaryPresence: false }
	)
	const projectQ = useQuicksignProjectQuery(projectId, { enabled: quicksignScope })
	const presenceQ = usePresenceStatusQuery(appointmentId ?? undefined, {
		enabled: meetingScope && Boolean(appointmentId),
	})
	const refetchMeetingSigners = meetingSignersQ.refetch
	const refetchProject = projectQ.refetch
	const refetchPresence = presenceQ.refetch
	const [presencePassed, setPresencePassed] = React.useState(false)
	const [confirmExit, setConfirmExit] = React.useState(false)
	const finishedRef = React.useRef(false)
	const meetingResult = meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined
	const project = projectQ.data as QuicksignProject | undefined
	const meetingSelf = userId
		? meetingResult?.signers?.find(signer => signer.userId === userId)
		: undefined
	const projectNotary = project?.signatories?.find(signer => signer.role === "notary")
	const isQsign = meetingScope
		? isQsignSigningProvider(meetingResult?.signingProvider)
		: isQsignSigningProvider(project?.signingProvider)
	const fieldOwnerId = meetingScope ? (meetingSelf?.userId ?? "") : (projectNotary?.id ?? "")
	const alreadySigned = meetingScope
		? meetingSelf?.status === "signed"
		: Boolean(projectNotary?.signedAt)
	const otherSignersPending = meetingScope
		? Boolean(
				meetingResult?.signers?.some(
					signer => signer.role !== "notary" && signer.status !== "signed"
				)
			)
		: Boolean(project?.signatories?.some(signer => signer.role !== "notary" && !signer.signedAt))
	const notYourTurn = meetingScope && meetingSelf?.status === "waiting"
	const waitingText =
		notYourTurn && meetingResult?.signers && userId
			? waitingForSignersText(meetingResult.signers, userId)
			: null
	const scope = React.useMemo<SigningScope | null>(() => {
		if (meetingScope && appointmentId) {
			return { kind: "meeting", appointmentId, documentFileObjectId: documentId }
		}
		if (quicksignScope && projectId) return { kind: "quicksign", quicksignProjectId: projectId }
		return null
	}, [appointmentId, documentId, meetingScope, projectId, quicksignScope])
	const presence = presenceQ.data as PresenceStatusResult | undefined
	const presenceOk = !meetingScope || presencePassed || enpPresenceSatisfied(presence)
	const beforeSign = React.useMemo<CeremonyBeforeSign>(
		() => ({
			required: true,
			includeAssent: true,
			title: "Signing terms",
			render: ({ fieldLabel, needsAssent, acceptAssent, onConfirmed, onCancel }) => (
				<EnpSigningTermsCard
					key={fieldLabel}
					fieldLabel={fieldLabel}
					needsAssent={needsAssent}
					pending={false}
					onCancel={onCancel}
					onConfirm={async () => {
						if (needsAssent) await acceptAssent()
						onConfirmed()
					}}
				/>
			),
		}),
		[]
	)

	const finish = React.useCallback(() => {
		if (finishedRef.current) return
		finishedRef.current = true
		if (!sessionId || !documentId) {
			window.location.assign(sessionReturnHref(appointmentId, documentId))
			return
		}
		returnToMeetingSession({
			meetingId: sessionId,
			documentId,
			kind: "sign",
			fallbackHref: sessionReturnHref(appointmentId, documentId),
		})
	}, [appointmentId, documentId, sessionId])
	const pollSigningState = React.useCallback(() => {
		if (meetingScope) void refetchMeetingSigners()
		if (quicksignScope) void refetchProject()
		if (meetingScope && presencePassed) void refetchPresence()
	}, [
		meetingScope,
		presencePassed,
		quicksignScope,
		refetchMeetingSigners,
		refetchPresence,
		refetchProject,
	])

	React.useEffect(() => {
		if (!alreadySigned) return
		toast.success("Already signed. Returning to the IEN session.")
		finish()
	}, [alreadySigned, finish])

	if (!documentId || !sessionId || !scope) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-destructive text-sm">This IEN signing link is incomplete.</p>
				<Button type="button" variant="outline" onClick={finish}>
					Return to session
				</Button>
			</div>
		)
	}
	if (sessionPending || !session?.user || !userId) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
				<Spinner />
				Loading signing…
			</div>
		)
	}
	if ((meetingScope && meetingSignersQ.isPending) || (quicksignScope && projectQ.isPending)) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
				<Spinner />
				Loading the IEN document…
			</div>
		)
	}
	if (
		(meetingScope && meetingSignersQ.isError) ||
		(quicksignScope && projectQ.isError) ||
		!isQsign ||
		!fieldOwnerId ||
		(meetingScope && meetingSelf?.role !== "notary") ||
		(quicksignScope && !projectNotary)
	) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-sm">You do not have access to this IEN signing session.</p>
				<Button type="button" variant="outline" onClick={finish}>
					Return to session
				</Button>
			</div>
		)
	}
	if (alreadySigned) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
				<Spinner />
				Returning to session…
			</div>
		)
	}

	const signer: QsignCeremonySigner = {
		id: userId,
		name: session.user.name?.trim() || session.user.email || "ENP",
		role: "enp",
	}

	return (
		<div className="bg-background flex h-[100dvh] min-h-0 flex-col">
			<header className="border-border flex shrink-0 items-start justify-between gap-3 border-b px-3 py-2.5 sm:px-4">
				<div className="min-w-0">
					<div className="flex flex-wrap items-center gap-2">
						<h1 className="text-base font-semibold sm:text-lg">Sign &amp; seal as notary (ENP)</h1>
						<Badge variant="secondary" className="shrink-0">
							ENP
						</Badge>
					</div>
					<p className="text-muted-foreground mt-0.5 truncate text-xs sm:text-sm">
						{documentTitle} · Complete the fields and seal in this tab.
					</p>
					<EnpSigningStepGuide presenceDone={presenceOk} />
				</div>
				<Button
					type="button"
					variant="outline"
					className="shrink-0"
					onClick={() => setConfirmExit(true)}
				>
					Return to session
				</Button>
			</header>
			<div className="flex min-h-0 flex-1 flex-col px-3 pt-2 max-sm:p-0 sm:px-4 sm:pb-4">
				{meetingScope && !presenceOk ? (
					<div className="min-h-0 flex-1 overflow-y-auto">
						{presenceQ.isPending ? (
							<div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
								<Spinner />
								Checking your presence…
							</div>
						) : (
							<IenPresenceGate
								appointmentId={appointmentId!}
								role="enp"
								returnPath="/ien-session"
								onGateOpen={() => {
									setPresencePassed(true)
									void presenceQ.refetch()
								}}
								onBack={finish}
							/>
						)}
					</div>
				) : (
					<QsignSignerCeremony
						scope={scope}
						signer={signer}
						fieldOwnerId={fieldOwnerId}
						otherSignersPending={otherSignersPending}
						notYourTurn={notYourTurn}
						waitingForText={waitingText}
						fill
						onPoll={pollSigningState}
						onClose={() => setConfirmExit(true)}
						onCompleted={finish}
						beforeSign={beforeSign}
					/>
				)}
			</div>
			<AlertDialog open={confirmExit} onOpenChange={setConfirmExit}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Leave notary signing?</AlertDialogTitle>
						<AlertDialogDescription>
							The document is not sealed yet. Fields you already signed stay saved; return from the
							IEN session to finish.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Keep signing</AlertDialogCancel>
						<AlertDialogAction onClick={finish}>Return to session</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	)
}
