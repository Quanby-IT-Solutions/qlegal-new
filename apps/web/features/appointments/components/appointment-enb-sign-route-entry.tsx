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
import { EnbSigningModal } from "@/features/appointments/components/meeting/dialogs/enb-signing-modal"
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

	const enbSigningData = enbSigningQ.data as MeetingEnbSigningStatus | undefined
	const enbSigningStatus = enbSigningData?.status ?? apt?.enbSigningStatus ?? "not_started"
	const myEnbPending = enbSigningData?.myPending ?? []
	const attestationRequired = apt
		? requiresNotarialAttestation({ kind: apt.kind, sessionMode: apt.sessionMode })
		: false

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
			if (event.status === "active") {
				setEnbModalOpen(true)
			}
		})
		return () => off()
	}, [appointmentId, enbSigningQ, userId])

	React.useEffect(() => {
		if (enbSigningStatus === "active" && myEnbPending.length > 0) {
			setEnbModalOpen(true)
		}
	}, [enbSigningStatus, myEnbPending.length])

	async function onSignEnbEntry(
		requestId: string,
		acknowledgment: string,
		signatureImageData: string
	) {
		setSigningEnbRequestId(requestId)
		try {
			const result = await signEnbEntry.mutateAsync({
				requestId,
				signatureAcknowledgment: acknowledgment,
				signatureImageData,
			})
			if (result.status.pendingCount === 0) {
				setEnbModalOpen(false)
				toast.success("Thank you — your notarial book entries are signed.")
			} else {
				toast.success("Entry signed. Please sign the remaining entries.")
			}
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not sign the ENB entry."))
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

	if (enbSigningStatus === "active") {
		return (
			<>
				<Card className="mx-auto max-w-lg">
					<CardHeader>
						<CardTitle className="text-base">Sign notarial book</CardTitle>
						<CardDescription>
							{myEnbPending.length > 0
								? "Rule §4 requires you to electronically sign the notarial book entry for this act."
								: "The principal must sign the notarial book before witnesses are prompted. This page will update when it is your turn."}
						</CardDescription>
					</CardHeader>
					<CardContent>
						{myEnbPending.length > 0 ? (
							<Button className="w-full" onClick={() => setEnbModalOpen(true)}>
								Sign notarial book
								{myEnbPending.length > 1 ? ` (${myEnbPending.length})` : ""}
							</Button>
						) : (
							<p className="text-muted-foreground text-sm">
								Waiting for earlier signers to complete the notarial book…
							</p>
						)}
					</CardContent>
				</Card>

				<EnbSigningModal
					open={enbModalOpen && myEnbPending.length > 0}
					onOpenChange={setEnbModalOpen}
					pending={myEnbPending}
					signingRequestId={signingEnbRequestId}
					attestationRequired={attestationRequired}
					notarizationType={apt?.notarizationType ?? "acknowledgment"}
					sessionMode={apt?.sessionMode ?? "in_person"}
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
