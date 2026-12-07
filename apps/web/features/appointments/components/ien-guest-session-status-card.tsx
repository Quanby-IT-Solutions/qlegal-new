"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { CheckmarkCircle02Icon, Clock01Icon, Pen01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueries } from "@tanstack/react-query"

import {
	signerUsesIenSigningPath,
	type Appointment,
	type AppointmentAttachment,
	type ListMeetingDocumentSignersResult,
	type SignedDocument,
} from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { authClient } from "@/services/better-auth/auth-client"
import { orpc } from "@/services/orpc/client"
import {
	downloadNotarizedPdfFromApiUrl,
	notifyNotarizedPdfOpenFailure,
	viewNotarizedPdfFromApiUrl,
} from "@/features/appointments/lib/open-notarized-pdf"
import { guestInviteIsOpen } from "@/features/notary-directory/lib/client-transaction-rows"
import { guestInviteeCanOpenNotarizedDocument } from "@/features/notary-directory/lib/notarized-document-link"
import { useSignedDocumentsQuery } from "@/features/signed/api/signed.hooks"
import { notarizedDocumentHref } from "@/features/signed/lib/notarized-highlight"
import { env } from "@/env"

import {
	buildIenSignHref,
	viewerIsHybridIenGuestInvitee,
	viewerSignsOnIenAsBookingClient,
} from "../lib/meeting-access"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

const PENDING_POLL_MS = 10_000

export type IenGuestSessionState = "loading" | "notarized" | "signed" | "sign" | "waiting"

/**
 * Where an in-person (IEN) guest stands on a hybrid session, from the documents they are
 * assigned to: notarized once every one is complete (the notary seals last), signed once
 * their own rows are all signed, otherwise still to sign.
 *
 * `requireAssignment` (hybrid in-person guest invitees): with no document listing the viewer yet, the
 * state is "waiting". The server only accepts their attestation once the notary has assigned
 * them, so there is nothing to sign until then. The booking client and remote invitees keep
 * "sign".
 */
export function ienGuestSessionState(args: {
	appointment: Pick<Appointment, "status" | "enbSigningStatus">
	viewerUserId: string | null | undefined
	documents: readonly (ListMeetingDocumentSignersResult | undefined)[]
	loading: boolean
	requireAssignment?: boolean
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
	if (args.requireAssignment && mine.length === 0) return "waiting"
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
 * The viewer's signing state per appointment, keyed by appointment id, for appointments where
 * they sign as an invited guest principal / witness or as the hybrid booking client who chose
 * in person. Only open ones are queried; finished ones read as "notarized", cancelled and
 * declined ones are left out. Polls every 10 s until each document completes unless `poll` is
 * false.
 */
export function useGuestInviteSigningStates(
	appointments: readonly Appointment[],
	options?: { poll?: boolean }
): Map<string, IenGuestSessionState> {
	const poll = options?.poll ?? true
	const { data: session } = authClient.useSession()
	const viewerUserId = session?.user?.id
	const tracksViewer = (appointment: Appointment) =>
		appointment.viewerIsGuestInvitee === true ||
		viewerSignsOnIenAsBookingClient(appointment, viewerUserId)
	const open = appointments.filter(
		appointment =>
			guestInviteIsOpen(appointment) ||
			(appointment.viewerIsGuestInvitee !== true &&
				viewerSignsOnIenAsBookingClient(appointment, viewerUserId) &&
				(appointment.status === "confirmed" || appointment.status === "in_session") &&
				appointment.enbSigningStatus !== "completed")
	)
	const attachmentQueries = useQueries({
		queries: open.map(appointment => ({
			...api.appointment.listAttachments.queryOptions({ input: { id: appointment.id } }),
			staleTime: 30_000,
			// An in-person guest waits for the notary to add and assign a document.
			refetchInterval: poll && viewerIsHybridIenGuestInvitee(appointment) ? PENDING_POLL_MS : false,
		})),
	})
	const docKeys = open.flatMap((appointment, index) =>
		((attachmentQueries[index]?.data as AppointmentAttachment[] | undefined) ?? []).map(
			attachment => ({ appointmentId: appointment.id, documentId: attachment.fileObjectId })
		)
	)
	const signerQueries = useQueries({
		queries: docKeys.map(key => ({
			...api.session.listMeetingDocumentSigners.queryOptions({
				input: { meetingId: key.appointmentId, documentId: key.documentId },
			}),
			staleTime: 5_000,
			refetchInterval: (query: {
				state: { data: ListMeetingDocumentSignersResult | undefined }
			}) => (poll && !query.state.data?.completed ? PENDING_POLL_MS : false),
		})),
	})

	const entries: [string, IenGuestSessionState][] = []
	for (const appointment of appointments) {
		if (!tracksViewer(appointment)) continue
		const index = open.indexOf(appointment)
		if (index < 0) {
			if (appointment.status === "ended" || appointment.enbSigningStatus === "completed") {
				entries.push([appointment.id, "notarized"])
			}
			continue
		}
		const attachmentsQ = attachmentQueries[index]
		const docIndexes = docKeys
			.map((key, docIndex) => (key.appointmentId === appointment.id ? docIndex : -1))
			.filter(docIndex => docIndex >= 0)
		entries.push([
			appointment.id,
			ienGuestSessionState({
				appointment,
				viewerUserId,
				documents: docIndexes.map(
					docIndex => signerQueries[docIndex]?.data as ListMeetingDocumentSignersResult | undefined
				),
				loading:
					Boolean(attachmentsQ?.isPending) ||
					docIndexes.some(docIndex => signerQueries[docIndex]?.isPending),
				requireAssignment: viewerIsHybridIenGuestInvitee(appointment),
			}),
		])
	}
	// Same identity while nothing changed, so callers can list it in memo / effect deps.
	const signature = entries.map(([id, state]) => `${id}:${state}`).join("|")
	// eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the signature above
	return React.useMemo(() => new Map(entries), [signature])
}

/** {@link useGuestInviteSigningStates} for one appointment. */
export function useGuestInviteSigningState(appointment: Appointment): IenGuestSessionState {
	const list = React.useMemo(() => [appointment], [appointment])
	const states = useGuestInviteSigningStates(list)
	if (appointment.status === "ended" || appointment.enbSigningStatus === "completed") {
		return "notarized"
	}
	return states.get(appointment.id) ?? "sign"
}

/**
 * Status for an invited guest principal or witness. In-person (IEN) guests see it instead of
 * the LiveKit lobby, which never admits them, and every guest sees it on the appointment page
 * after signing: "Your signature is recorded", then "Notarization completed" — never "Session
 * in progress" or a "Join meeting" prompt as the lead.
 */
export function IenGuestSessionStatusCard({
	appointment,
	className,
}: {
	appointment: Appointment
	className?: string
}) {
	const state = useGuestInviteSigningState(appointment)
	const inPerson = signerUsesIenSigningPath(
		appointment.sessionMode,
		appointment.viewerAppearanceMode
	)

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
						The notary has completed the notarization of this document. There is nothing else you
						need to do.
					</p>
					{guestInviteeCanOpenNotarizedDocument({
						viewerIsGuestInvitee: appointment.viewerIsGuestInvitee === true,
						viewerInviteRole: appointment.viewerInviteRole,
					}) ? (
						<InvitedPrincipalNotarizedDownloads appointmentId={appointment.id} />
					) : null}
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

	if (state === "waiting") {
		return (
			<Alert className={className}>
				<HugeiconsIcon icon={Clock01Icon} strokeWidth={2} />
				<AlertTitle>Waiting for the notary to assign you</AlertTitle>
				<AlertDescription>
					<p>
						You are invited to sign in person. The notary has not assigned you to the document yet.
						This page updates on its own; you can open signing as soon as they do.
					</p>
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
						{inPerson
							? "The notary will complete the notarization. This page updates when it is done; there is no live session to join for in-person signers."
							: "The notary will complete the notarization. This page updates when it is done. If the live session is still running, you can rejoin it from this page."}
					</p>
				</AlertDescription>
			</Alert>
		)
	}

	if (!inPerson) {
		return (
			<Alert className={className}>
				<HugeiconsIcon icon={Pen01Icon} strokeWidth={2} />
				<AlertTitle>You sign in the live session</AlertTitle>
				<AlertDescription>
					<p>
						You are invited to sign on video. Join the live session when the notary starts it; you
						sign there.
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
					Your seat is in person, so you sign on the signing page instead of joining the live video
					session.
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

function InvitedPrincipalNotarizedDownloads({ appointmentId }: { appointmentId: string }) {
	const listQ = useSignedDocumentsQuery(true)
	const documents = (
		Array.isArray(listQ.data) ? (listQ.data as SignedDocument[]) : []
	).filter(
		doc => doc.appointmentId === appointmentId && doc.viewerRelation === "invited_signer"
	)

	if (listQ.isPending) return null

	if (documents.length === 0) {
		return (
			<p className="text-muted-foreground text-xs">
				When the sealed file is ready, it will also appear on your{" "}
				<Link href={"/notarized" as Route} className="text-foreground font-medium underline">
					Notarized
				</Link>{" "}
				page.
			</p>
		)
	}

	return (
		<div className="space-y-2">
			{documents.map(doc => (
				<InvitedPrincipalNotarizedDownloadRow key={doc.id} document={doc} />
			))}
			<Link
				href={notarizedDocumentHref(appointmentId, documents[0]?.documentFileId) as Route}
				className={buttonVariants({ variant: "ghost", size: "sm" })}
			>
				Open on Notarized page
			</Link>
		</div>
	)
}

function InvitedPrincipalNotarizedDownloadRow({ document }: { document: SignedDocument }) {
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const notarizedPdfBase = `${apiBase}/v1/sessions/meetings/${document.appointmentId}/documents/${document.documentFileId}/notarized-pdf`
	const docName = document.documentTitle.trim() || "document.pdf"
	const downloadName = docName.toLowerCase().endsWith(".pdf") ? docName : `${docName}.pdf`
	const notarizedDownloadName = `${downloadName.replace(/\.pdf$/i, "")}-notarized.pdf`
	const [busy, setBusy] = React.useState<"view" | "download" | null>(null)

	async function handleView() {
		setBusy("view")
		try {
			await viewNotarizedPdfFromApiUrl(notarizedPdfBase, {
				bypassCache: true,
				maxAttempts: 1,
				timeoutMs: 45_000,
			})
		} catch (e) {
			notifyNotarizedPdfOpenFailure(e)
		} finally {
			setBusy(null)
		}
	}

	async function handleDownload() {
		setBusy("download")
		try {
			await downloadNotarizedPdfFromApiUrl(`${notarizedPdfBase}?download=1`, notarizedDownloadName, {
				bypassCache: true,
				maxAttempts: 1,
				timeoutMs: 45_000,
			})
		} catch (e) {
			notifyNotarizedPdfOpenFailure(e)
		} finally {
			setBusy(null)
		}
	}

	return (
		<div className="flex flex-wrap items-center gap-2">
			<p className="text-foreground min-w-0 flex-1 text-xs font-medium">{document.documentTitle}</p>
			<Button type="button" size="sm" variant="secondary" disabled={busy !== null} onClick={() => void handleView()}>
				{busy === "view" ? "Opening…" : "View"}
			</Button>
			<Button type="button" size="sm" disabled={busy !== null} onClick={() => void handleDownload()}>
				{busy === "download" ? "Downloading…" : "Download"}
			</Button>
		</div>
	)
}
