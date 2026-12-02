"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import {
	requiresNotarialAttestation,
	type Appointment,
	type MeetingEnbSigningStatus,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { authClient } from "@/services/better-auth/auth-client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import {
	useMeetingEnbSigningStatusQuery,
	useSignMeetingEnbEntryMutation,
} from "@/features/appointments/api/meeting.hooks"
import { IenPresenceGate } from "@/features/appointments/components/ien-presence-gate"
import { EnbSigningModal } from "@/features/appointments/components/meeting/dialogs/enb-signing-modal"
import {
	clientEnbSignedConfirmation,
	ENB_SIGN_ERROR_TOAST,
} from "@/features/appointments/lib/enb-signing-ux"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"

export function AppointmentEnbSignRouteEntry({ appointmentId }: { appointmentId: string }) {
	const router = useRouter()
	const { data: session, isPending: sessionPending } = authClient.useSession()
	const userId = session?.user?.id

	const returnPath = `/appointments/${appointmentId}/enb-sign`

	const aptQ = useAppointmentQuery(appointmentId)
	const apt = aptQ.data as Appointment | undefined
	const enbSigningQ = useMeetingEnbSigningStatusQuery(appointmentId, {
		enabled: Boolean(userId),
	})
	const signEnbEntry = useSignMeetingEnbEntryMutation(appointmentId)

	const [enbModalOpen, setEnbModalOpen] = React.useState(false)
	const [signingEnbRequestId, setSigningEnbRequestId] = React.useState<string | null>(null)
	/** True after the principal dismisses with Later — allow a quiet continue path. */
	const [dismissedForLater, setDismissedForLater] = React.useState(false)

	const enbSigningData = enbSigningQ.data as MeetingEnbSigningStatus | undefined
	const enbSigningStatus = enbSigningData?.status ?? apt?.enbSigningStatus ?? "not_started"
	const myEnbPending = enbSigningData?.myPending ?? []
	const ienLiveUsesDoconchainPrincipalSignature =
		enbSigningData?.ienLiveUsesDoconchainPrincipalSignature === true
	const attestationRequired = apt
		? requiresNotarialAttestation({ kind: apt.kind, sessionMode: apt.sessionMode })
		: false
	const hasPending = myEnbPending.length > 0
	const [presenceVerified, setPresenceVerified] = React.useState(false)
	const needsPresenceGate =
		enbSigningData?.myPendingRequiresPresence === true && hasPending && !presenceVerified

	React.useEffect(() => {
		if (sessionPending || session?.user?.id) return
		savePostLoginRedirect(returnPath)
		router.replace(`/login?redirect=${encodeURIComponent(returnPath)}` as Route)
	}, [returnPath, router, session?.user?.id, sessionPending])

	React.useEffect(() => {
		if (!userId) return undefined
		const off = subscribeQlegalEvent("session:enb-signing", event => {
			if (event.appointmentId !== appointmentId) return
			void enbSigningQ.refetch()
		})
		return () => off()
	}, [appointmentId, enbSigningQ, userId])

	/** Open the acknowledgment as soon as pending entries are ready (email / Messages lander). */
	React.useEffect(() => {
		const padOpen =
			enbSigningStatus === "active" || (enbSigningStatus === "completed" && hasPending)
		if (!padOpen || !hasPending || dismissedForLater || needsPresenceGate) {
			return
		}
		setEnbModalOpen(true)
	}, [dismissedForLater, enbSigningStatus, hasPending, needsPresenceGate, myEnbPending[0]?.id])

	async function onSignEnbEntry(
		requestId: string,
		acknowledgment: string,
		signatureImageData: string | undefined
	) {
		setSigningEnbRequestId(requestId)
		const documentTitle =
			myEnbPending.find(request => request.id === requestId)?.documentTitle ?? null
		try {
			const result = await signEnbEntry.mutateAsync({
				requestId,
				signatureAcknowledgment: acknowledgment,
				signatureImageData,
			})
			if (result.status.pendingCount === 0) {
				setEnbModalOpen(false)
				setDismissedForLater(false)
				toast.success(
					clientEnbSignedConfirmation({
						notarizationType: apt?.notarizationType ?? "acknowledgment",
						remainingPendingCount: 0,
						documentTitle,
					})
				)
			} else {
				toast.success(
					clientEnbSignedConfirmation({
						notarizationType: apt?.notarizationType ?? "acknowledgment",
						remainingPendingCount: result.status.pendingCount,
						documentTitle,
					})
				)
			}
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, ENB_SIGN_ERROR_TOAST))
		} finally {
			setSigningEnbRequestId(null)
		}
	}

	if (sessionPending || !session?.user?.id) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				Redirecting to sign in…
			</div>
		)
	}

	if (aptQ.isPending || enbSigningQ.isPending) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				Loading…
			</div>
		)
	}

	if (enbSigningStatus === "not_started") {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">Notarial book signing not open yet</CardTitle>
					<CardDescription>
						The notary must complete notarization first. This page will update automatically once
						ENB signing is open.
					</CardDescription>
				</CardHeader>
			</Card>
		)
	}

	if (enbSigningStatus === "active" || (enbSigningStatus === "completed" && hasPending)) {
		// Pure live DocOnChain: nothing left to pad-sign. Mixed meetings can still have
		// pending pre-signed ENB rows — fall through to the pad when hasPending.
		if (ienLiveUsesDoconchainPrincipalSignature && !hasPending) {
			return (
				<Card className="mx-auto max-w-lg">
					<CardHeader>
						<CardTitle className="text-base">No action needed here</CardTitle>
						<CardDescription>
							Your notarial acknowledgment was recorded before you signed the document. Your
							Blockchain signature is written to the Electronic Notarial Book automatically when the
							notary seals the document. You may close this page.
						</CardDescription>
					</CardHeader>
				</Card>
			)
		}

		if (needsPresenceGate) {
			return (
				<IenPresenceGate
					appointmentId={appointmentId}
					role={myEnbPending[0]?.signerRole === "witness" ? "witness" : "principal"}
					returnPath={returnPath}
					target="notarial_book"
					onGateOpen={() => setPresenceVerified(true)}
				/>
			)
		}

		return (
			<>
				{!hasPending ? (
					<Card className="mx-auto max-w-lg">
						<CardHeader>
							<CardTitle className="text-base">Waiting for your turn</CardTitle>
							<CardDescription>
								The principal must confirm the notarial book before witnesses are prompted. This
								page will update when it is your turn.
							</CardDescription>
						</CardHeader>
					</Card>
				) : dismissedForLater && !enbModalOpen ? (
					<Card className="mx-auto max-w-lg">
						<CardHeader>
							<CardTitle className="text-base">Acknowledgment paused</CardTitle>
							<CardDescription>
								When you are ready, continue to check the acknowledgment and record your document
								signature on the notarial book.
							</CardDescription>
						</CardHeader>
						<CardContent>
							<Button
								className="w-full"
								onClick={() => {
									setDismissedForLater(false)
									setEnbModalOpen(true)
								}}
							>
								Continue acknowledgment
							</Button>
						</CardContent>
					</Card>
				) : (
					<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
						<Spinner />
						Opening acknowledgment…
					</div>
				)}

				<EnbSigningModal
					open={enbModalOpen && hasPending}
					onOpenChange={open => {
						setEnbModalOpen(open)
						if (!open) setDismissedForLater(true)
					}}
					pending={myEnbPending}
					signingRequestId={signingEnbRequestId}
					attestationRequired={attestationRequired}
					notarizationType={apt?.notarizationType ?? "acknowledgment"}
					sessionMode={apt?.sessionMode ?? "in_person"}
					useDoconchainPrincipalSignature={false}
					autoSignSavedSignature={Boolean(
						apt?.sessionMode === "in_person" &&
						myEnbPending[0]?.signerRole === "principal" &&
						myEnbPending[0] &&
						"preSignedForSigner" in myEnbPending[0] &&
						myEnbPending[0].preSignedForSigner
					)}
					onSign={onSignEnbEntry}
				/>
			</>
		)
	}

	if (enbSigningStatus === "completed") {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">Notarial book signed</CardTitle>
					<CardDescription>
						Your electronic notarial book signature is recorded. You may close this page.
					</CardDescription>
				</CardHeader>
			</Card>
		)
	}

	return null
}
