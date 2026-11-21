"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { CheckmarkCircle02Icon, Clock01Icon, Pen01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueries } from "@tanstack/react-query"

import type {
	Appointment,
	AppointmentAttachment,
	ListMeetingDocumentSignersResult,
} from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { buttonVariants } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { authClient } from "@/services/better-auth/auth-client"
import { orpc } from "@/services/orpc/client"
import { useAppointmentAttachmentsQuery } from "@/features/appointments/api/meeting.hooks"

import { buildIenSignHref } from "../lib/meeting-access"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

const PENDING_POLL_MS = 10_000

export type IenGuestSessionState = "loading" | "notarized" | "signed" | "sign"

/**
 * Where an in-person (IEN) guest stands on a hybrid session, from the documents they are
 * assigned to: notarized once every one is complete (the notary seals last), signed once
 * their own rows are all signed, otherwise still to sign.
 */
export function ienGuestSessionState(args: {
	appointment: Pick<Appointment, "status" | "enbSigningStatus">
	viewerUserId: string | null | undefined
	documents: readonly (ListMeetingDocumentSignersResult | undefined)[]
	loading: boolean
}): IenGuestSessionState {
	if (args.appointment.enbSigningStatus === "completed" || args.appointment.status === "ended") {
		return "notarized"
	}
	if (args.loading) return "loading"
	const loaded = args.documents.filter(
		(doc): doc is ListMeetingDocumentSignersResult => doc !== undefined
	)
	const mine = args.viewerUserId
		? loaded.filter(doc => doc.signers.some(signer => signer.userId === args.viewerUserId))
		: []
	const relevant = mine.length > 0 ? mine : loaded
	if (relevant.length > 0 && relevant.every(doc => doc.completed)) return "notarized"
	if (
		mine.length > 0 &&
		mine.every(doc =>
			doc.signers.some(signer => signer.userId === args.viewerUserId && signer.status === "signed")
		)
	) {
		return "signed"
	}
	return "sign"
}

/**
 * Status for an invited guest principal or witness who signs in person on a hybrid session.
 * Shown instead of the LiveKit lobby, which never admits them: after notarization they see
 * that it is complete rather than "You do not have access to this session."
 */
export function IenGuestSessionStatusCard({
	appointment,
	className,
}: {
	appointment: Appointment
	className?: string
}) {
	const { data: session } = authClient.useSession()
	const viewerUserId = session?.user?.id
	const terminal = appointment.enbSigningStatus === "completed" || appointment.status === "ended"
	const enabled = !terminal && appointment.status !== "cancelled"
	const attachmentsQ = useAppointmentAttachmentsQuery(appointment.id, { enabled })
	const attachments = React.useMemo(
		() => (enabled ? ((attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []) : []),
		[attachmentsQ.data, enabled]
	)
	const signerQueries = useQueries({
		queries: attachments.map(attachment => ({
			...api.session.listMeetingDocumentSigners.queryOptions({
				input: { meetingId: appointment.id, documentId: attachment.fileObjectId },
			}),
			enabled,
			staleTime: 5_000,
			refetchInterval: (query: {
				state: { data: ListMeetingDocumentSignersResult | undefined }
			}) => (query.state.data?.completed ? false : PENDING_POLL_MS),
		})),
	})
	const documents = signerQueries.map(
		query => query.data as ListMeetingDocumentSignersResult | undefined
	)
	const state = ienGuestSessionState({
		appointment,
		viewerUserId,
		documents,
		loading: enabled && (attachmentsQ.isPending || signerQueries.some(query => query.isPending)),
	})

	if (appointment.status === "cancelled") return null

	if (state === "loading") {
		return (
			<div className="text-muted-foreground flex items-center gap-2 py-4 text-sm">
				<Spinner />
				Checking your signing status…
			</div>
		)
	}

	if (state === "notarized") {
		return (
			<Alert className={className}>
				<HugeiconsIcon icon={CheckmarkCircle02Icon} className="text-emerald-600" strokeWidth={2} />
				<AlertTitle>Notarization completed</AlertTitle>
				<AlertDescription className="space-y-3">
					<p>
						The notary has completed the notarization of this document. You signed in person, so
						there is no live session to join and nothing else you need to do.
					</p>
					<Link
						href={"/transactions" as Route}
						className={buttonVariants({ variant: "outline", size: "sm" })}
					>
						Back to transactions
					</Link>
				</AlertDescription>
			</Alert>
		)
	}

	if (state === "signed") {
		return (
			<Alert className={className}>
				<HugeiconsIcon icon={Clock01Icon} strokeWidth={2} />
				<AlertTitle>Your signature is recorded</AlertTitle>
				<AlertDescription>
					<p>
						The notary will complete the notarization. This page updates when it is done; there is
						no live session to join for in-person signers.
					</p>
				</AlertDescription>
			</Alert>
		)
	}

	const role = appointment.viewerInviteRole === "principal" ? "principal" : "witness"
	return (
		<Alert className={className}>
			<HugeiconsIcon icon={Pen01Icon} strokeWidth={2} />
			<AlertTitle>You sign this document in person</AlertTitle>
			<AlertDescription className="space-y-3">
				<p>
					Your seat on this hybrid session is in-person, so you sign in the signing page instead of
					joining the live video session.
				</p>
				<Link
					href={buildIenSignHref({ appointmentId: appointment.id, role }) as Route}
					className={buttonVariants({ size: "sm" })}
				>
					Open signing
				</Link>
			</AlertDescription>
		</Alert>
	)
}
