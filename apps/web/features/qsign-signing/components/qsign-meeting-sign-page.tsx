"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"

import type { ListMeetingDocumentSignersResult } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { useListMeetingDocumentSignersQuery } from "@/features/appointments/api/meeting.hooks"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import {
	QsignSignerCeremony,
	type QsignCeremonySigner,
} from "@/features/qsign-signing/components/qsign-signer-ceremony"
import { isQsignSigningProvider } from "@/features/qsign-signing/lib/signing-ui-data-source"
import { returnToMeetingSession } from "@/features/qsign-signing/lib/qsign-work-tab"

type CeremonyRole = QsignCeremonySigner["role"]

function parseRole(value: string | null): CeremonyRole {
	if (value === "enp" || value === "witness" || value === "principal") return value
	return "principal"
}

export function QsignMeetingSignPage({ meetingId }: { meetingId: string }) {
	const searchParams = useSearchParams()
	const documentId = searchParams.get("documentFileId")?.trim() ?? ""
	const role = parseRole(searchParams.get("role"))
	const { data: session, isPending: sessionPending } = authClient.useSession()
	const userId = session?.user?.id
	const signersQ = useListMeetingDocumentSignersQuery(meetingId, documentId || "__missing__", {
		pollWhileSigning: true,
	})

	const signersResult = signersQ.data as ListMeetingDocumentSignersResult | undefined
	const isQsign = isQsignSigningProvider(signersResult?.signingProvider)
	const roster = signersResult?.signers ?? []
	const self = userId ? roster.find(row => row.userId === userId) : undefined
	const displayName =
		self?.displayName?.trim() || session?.user?.name?.trim() || session?.user?.email || "Signer"

	const otherSignersPending =
		role === "enp" && roster.some(row => row.role !== "notary" && row.status !== "signed")
	const alreadySigned = self?.status === "signed"

	React.useEffect(() => {
		if (sessionPending) return
		if (session?.user) return
		const next = `/appointments/${meetingId}/qsign-sign?${searchParams.toString()}`
		savePostLoginRedirect(next)
		window.location.assign(`/login?next=${encodeURIComponent(next)}`)
	}, [meetingId, searchParams, session?.user, sessionPending])

	React.useEffect(() => {
		if (!alreadySigned || !documentId) return
		toast.success("Already signed. Returning to the meeting.")
		returnToMeetingSession({
			meetingId,
			documentId,
			kind: "sign",
		})
	}, [alreadySigned, documentId, meetingId])

	function finish() {
		if (!documentId) {
			window.location.assign(`/appointments/${meetingId}/meeting`)
			return
		}
		returnToMeetingSession({
			meetingId,
			documentId,
			kind: "sign",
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
					href={`/appointments/${meetingId}/meeting` as Route}
					className={cn(buttonVariants({ variant: "outline" }))}
				>
					Back to meeting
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

	if (alreadySigned) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
				<Spinner />
				Returning to session…
			</div>
		)
	}

	return (
		<div className="flex h-[100dvh] min-h-0 flex-col gap-3 p-4">
			<header className="flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0">
					<h1 className="text-lg font-semibold">
						{role === "enp" ? "Sign as ENP" : role === "witness" ? "Sign as Witness" : "Sign as Principal"}
					</h1>
					<p className="text-muted-foreground text-sm">
						Review the document, apply your signature, accept the terms, then complete. The meeting
						video stays open in the other tab.
					</p>
				</div>
				<Button type="button" variant="outline" onClick={finish}>
					Return to session
				</Button>
			</header>
			<div className="min-h-0 flex-1">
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
					fill
					onPoll={() => {
						void signersQ.refetch()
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
