"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"

import type { ListIenAttestationsResponse, ListMeetingDocumentSignersResult } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { useListAppointmentIenAttestationsQuery } from "@/features/appointments/api/ien-attestation.hooks"
import { useListMeetingDocumentSignersQuery } from "@/features/appointments/api/meeting.hooks"
import { waitingForSignersText } from "@/features/appointments/components/meeting/document/signing-turn"
import { appointmentSessionReturnPath } from "@/features/appointments/lib/meeting-access"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import {
	QsignSignerCeremony,
	type QsignCeremonySigner,
} from "@/features/qsign-signing/components/qsign-signer-ceremony"
import { returnToMeetingSession } from "@/features/qsign-signing/lib/qsign-work-tab"
import { isQsignSigningProvider } from "@/features/qsign-signing/lib/signing-ui-data-source"

type CeremonyRole = QsignCeremonySigner["role"]

/** Stable empty roster, so memoized values keyed on it do not change every render. */
const NO_SIGNERS: ListMeetingDocumentSignersResult["signers"] = []

function roleFromRoster(role: "notary" | "principal" | "witness" | undefined): CeremonyRole | null {
	if (role === "notary") return "enp"
	if (role === "witness") return "witness"
	if (role === "principal") return "principal"
	return null
}

function roleTitle(role: CeremonyRole): string {
	if (role === "enp") return "Sign as ENP"
	if (role === "witness") return "Sign as Witness"
	return "Sign as Principal"
}

export function QsignMeetingSignPage({ meetingId }: { meetingId: string }) {
	const searchParams = useSearchParams()
	const documentId = searchParams.get("documentFileId")?.trim() ?? ""
	const { data: session, isPending: sessionPending } = authClient.useSession()
	const userId = session?.user?.id
	const appointmentQ = useAppointmentQuery(meetingId)
	const signersQ = useListMeetingDocumentSignersQuery(meetingId, documentId || "__missing__", {
		pollWhileSigning: true,
		// Re-read while the ENP is not connected, so this page unlocks when they join.
		pollNotaryPresence: true,
	})

	const signersResult = signersQ.data as ListMeetingDocumentSignersResult | undefined
	const isQsign = isQsignSigningProvider(signersResult?.signingProvider)
	const roster = signersResult?.signers ?? NO_SIGNERS
	const self = userId ? roster.find(row => row.userId === userId) : undefined
	const role = roleFromRoster(self?.role)
	const displayName =
		self?.displayName?.trim() || session?.user?.name?.trim() || session?.user?.email || "Signer"
	const sessionReturnPath = appointmentSessionReturnPath({
		appointmentId: meetingId,
		appointment: appointmentQ.data ?? null,
		isEnp: role === "enp",
		viewerUserId: userId,
	})

	const isPreSigned = signersResult?.signingMode === "pre_signed"
	const attestationsQ = useListAppointmentIenAttestationsQuery(meetingId, documentId || null, {
		enabled: Boolean(documentId) && role === "enp" && isPreSigned && !signersQ.isPending,
	})
	const attestations = attestationsQ.data as ListIenAttestationsResponse | undefined
	const pendingPartyAttestations = (attestations?.partyAttestations ?? []).filter(p => !p.attested)
	// Pre-signed: ENP ink waits until principals/witnesses have attested (joined + acknowledged).
	// While the attestation list is still loading, keep Sign disabled so Apply cannot race the gate.
	const partyAttestationsIncomplete =
		role === "enp" &&
		isPreSigned &&
		(attestationsQ.isPending ||
			attestations?.partyAttestationsComplete === false ||
			pendingPartyAttestations.length > 0)
	const attestationWaitingText =
		partyAttestationsIncomplete && pendingPartyAttestations.length > 0
			? `Waiting for attestation from ${pendingPartyAttestations
					.map(p => `${p.name} (${p.role})`)
					.join(", ")} before the notary can sign.`
			: partyAttestationsIncomplete
				? "Waiting for the principal to join and attest before the notary can sign."
				: null

	const otherSignersPending =
		(role === "enp" && roster.some(row => row.role !== "notary" && row.status !== "signed")) ||
		partyAttestationsIncomplete
	const alreadySigned = self?.status === "signed"
	// Labels the other parties' fields, and re-reads them when someone finishes.
	const signerNames = React.useMemo(
		() =>
			Object.fromEntries(
				roster
					.filter(row => row.displayName.trim())
					.map(row => [row.userId, row.displayName.trim()])
			),
		[roster]
	)
	const peerRefreshKey = roster
		.map(row => `${row.userId}:${row.status}:${row.displayName}`)
		.join("|")
	// Remote meeting: other signers wait until the ENP is connected (server-checked too).
	const notaryAbsent = role !== "enp" && signersResult?.notaryPresent === false

	React.useEffect(() => {
		if (sessionPending) return
		if (session?.user) return
		const next = `/appointments/${meetingId}/qsign-sign?${searchParams.toString()}`
		savePostLoginRedirect(next)
		const invited = Boolean(searchParams.get("recipientId") && searchParams.get("inviteToken"))
		window.location.assign(
			`/${invited ? "register" : "login"}?redirect=${encodeURIComponent(next)}`
		)
	}, [meetingId, searchParams, session?.user, sessionPending])

	React.useEffect(() => {
		if (!alreadySigned || !documentId) return
		toast.success("Already signed. Returning to the session.")
		returnToMeetingSession({
			meetingId,
			documentId,
			kind: "sign",
			fallbackHref: sessionReturnPath,
		})
	}, [alreadySigned, documentId, meetingId, sessionReturnPath])

	function finish() {
		if (!documentId) {
			window.location.assign(sessionReturnPath)
			return
		}
		returnToMeetingSession({
			meetingId,
			documentId,
			kind: "sign",
			fallbackHref: sessionReturnPath,
		})
	}

	if (sessionPending || !session?.user || !userId) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
				<Spinner />
				Loading…
			</div>
		)
	}

	if (!documentId) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-destructive text-sm">Missing document for signing.</p>
				<Link
					href={sessionReturnPath as Route}
					className={cn(buttonVariants({ variant: "outline" }))}
				>
					Back to session
				</Link>
			</div>
		)
	}

	if (signersQ.isPending && !signersResult) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
				<Spinner />
				Loading signing…
			</div>
		)
	}

	if (signersQ.isError) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-sm">You do not have access to this meeting signing session.</p>
				<Button type="button" variant="outline" onClick={finish}>
					Return to session
				</Button>
			</div>
		)
	}

	if (!isQsign) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-sm">This document is not using in-house signing.</p>
				<Button type="button" variant="outline" onClick={finish}>
					Return to session
				</Button>
			</div>
		)
	}

	if (!self || !role) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-sm">You are not assigned as a signer on this document.</p>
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

	return (
		<div className="bg-background flex h-[100dvh] min-h-0 flex-col">
			{/* Desktop chrome only — mobile shell owns slim header + bottom dock (qsign parity). */}
			<header className="border-border hidden shrink-0 items-start justify-between gap-3 border-b px-3 py-2.5 sm:px-4 lg:flex">
				<div className="min-w-0">
					<div className="flex flex-wrap items-center gap-2">
						<h1 className="text-base font-semibold sm:text-lg">{roleTitle(role)}</h1>
						<Badge variant="secondary" className="shrink-0 capitalize">
							{role === "enp" ? "ENP" : role}
						</Badge>
					</div>
					<p className="text-muted-foreground mt-0.5 text-xs sm:text-sm">
						Sign every field, accept the terms, then Complete signature. Meeting video stays in the
						other tab.
					</p>
				</div>
				<Button type="button" variant="outline" className="shrink-0" onClick={finish}>
					Return to session
				</Button>
			</header>
			<div className="flex min-h-0 flex-1 flex-col px-3 pt-2 max-lg:p-0 sm:px-4 lg:pb-4">
				<QsignSignerCeremony
					scope={{
						kind: "meeting",
						appointmentId: meetingId,
						documentFileObjectId: documentId,
					}}
					signer={{
						id: userId,
						name: displayName,
						role,
					}}
					fieldOwnerId={userId}
					otherSignersPending={otherSignersPending}
					notYourTurn={self?.status === "waiting"}
					notaryAbsent={notaryAbsent}
					signerNames={signerNames}
					peerRefreshKey={peerRefreshKey}
					waitingForText={attestationWaitingText ?? waitingForSignersText(roster, userId) ?? null}
					fill
					onPoll={() => {
						void signersQ.refetch()
						if (isPreSigned && role === "enp") void attestationsQ.refetch()
					}}
					onClose={finish}
					onCompleted={() => {
						finish()
					}}
				/>
			</div>
		</div>
	)
}
