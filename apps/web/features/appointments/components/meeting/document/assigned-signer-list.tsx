"use client"

import * as React from "react"

import type { ListMeetingDocumentSignersResult } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { cn } from "@/core/lib/utils"
import { CorrectEmailButton } from "@/features/appointments/components/correct-email-button"
import { CorrectSignerEmailDialog } from "@/features/qsign-signing/components/correct-signer-email-dialog"
import {
	signerEmailCorrectionBlock,
	SIGNER_EMAIL_CORRECTION_BLOCK_REASON,
	type RosterSigner,
	type SignerEmailCorrectionContext,
} from "@/features/qsign-signing/lib/signer-email-correction"

function statusBadgeVariant(
	status: ListMeetingDocumentSignersResult["signers"][number]["status"]
): "default" | "secondary" | "outline" {
	if (status === "signed") return "default"
	if (status === "current") return "secondary"
	return "outline"
}

function statusLabel(signer: ListMeetingDocumentSignersResult["signers"][number]): string {
	if (signer.isViewer) return "Presigned"
	if (signer.status === "signed") return "Signed"
	if (signer.status === "current") return "Current"
	return "Waiting"
}

function appearanceLabel(
	appearance: ListMeetingDocumentSignersResult["signers"][number]["appearanceMode"]
): string | null {
	if (appearance === "in_person") return "in person"
	if (appearance === "remote") return "remote"
	return null
}

function roleLabel(role: string): string {
	const value = role.trim().toLowerCase()
	if (value === "notary" || value === "enp") return "Notary"
	if (value === "witness") return "Witness"
	return "Principal"
}

/**
 * Edit email for invited guest addresses (not the booking client, not the notary).
 * An invited person may already appear on the roster once an account matches the
 * invite email, even before they open the invite / join the room.
 */
function CorrectSignerEmailAction({
	signer,
	context,
	meeting,
}: {
	signer: RosterSigner
	context: SignerEmailCorrectionContext
	meeting?: { meetingId: string; documentId: string }
}) {
	const [open, setOpen] = React.useState(false)
	const block = signerEmailCorrectionBlock(signer, context)
	if (block === "not-permitted" || block === "notary" || block === "no-slot") return null

	return (
		<>
			<CorrectEmailButton
				disabled={block !== null}
				title={
					block
						? SIGNER_EMAIL_CORRECTION_BLOCK_REASON[block]
						: `Edit email for ${signer.email || signer.displayName}`
				}
				data-testid={`correct-signer-email-${signer.userId}`}
				onClick={() => setOpen(true)}
			/>
			{context.quicksignProjectId && open ? (
				<CorrectSignerEmailDialog
					open={open}
					onOpenChange={setOpen}
					signer={signer}
					quicksignProjectId={context.quicksignProjectId}
					meeting={meeting}
				/>
			) : null}
		</>
	)
}

function isInvitedGuestSigner(
	signer: RosterSigner,
	invited: { userIds: ReadonlySet<string>; emails: ReadonlySet<string> }
): boolean {
	const email = signer.email.trim().toLowerCase()
	return invited.userIds.has(signer.userId) || (email.length > 0 && invited.emails.has(email))
}

/**
 * Invited addresses nobody has joined from. A plain typo belongs to no account,
 * so it never reaches the meeting roster — and it is exactly the row the ENP
 * needs in order to fix it. Shown apart from the real signers, and never
 * counted among them.
 */
function PendingInviteRows({
	invites,
	correction,
	meeting,
}: {
	invites: NonNullable<ListMeetingDocumentSignersResult["unlinkedSigners"]>
	correction: SignerEmailCorrectionContext
	meeting?: { meetingId: string; documentId: string }
}) {
	if (!invites.length) return null
	return (
		<ul className="space-y-1.5" data-testid="pending-signer-invites">
			{invites.map(invite => (
				<li
					key={invite.quicksignSignerId}
					className="bg-background flex items-center justify-between gap-2 rounded border border-dashed px-2.5 py-2"
				>
					<div className="min-w-0 flex-1">
						<p className="truncate text-xs font-medium">{invite.displayName}</p>
						<p className="text-muted-foreground truncate text-[0.625rem]">
							#{invite.sequence} · {roleLabel(invite.role)} · {invite.email}
						</p>
					</div>
					<div className="flex shrink-0 items-center gap-1">
						<CorrectSignerEmailAction
							signer={
								{
									userId: invite.quicksignSignerId,
									email: invite.email,
									displayName: invite.displayName,
									sequence: invite.sequence,
									role: invite.role,
									signedAt: null,
									status: "waiting",
									quicksignSignerId: invite.quicksignSignerId,
								} as RosterSigner
							}
							context={correction}
							meeting={meeting}
						/>
						<Badge variant="outline" className="shrink-0 text-[0.625rem]">
							Invited
						</Badge>
					</div>
				</li>
			))}
		</ul>
	)
}

export const AssignedSignerList = React.memo(function AssignedSignerList({
	signers,
	compact = false,
	correction,
	meeting,
	pendingInvites,
	bookingClientUserId,
	invitedGuestUserIds,
	invitedGuestEmails,
}: {
	signers: ListMeetingDocumentSignersResult["signers"]
	compact?: boolean
	/** Omitted on surfaces that only display the roster (QUA-716). */
	correction?: SignerEmailCorrectionContext
	meeting?: { meetingId: string; documentId: string }
	/** Invited slots with no account behind them yet. */
	pendingInvites?: ListMeetingDocumentSignersResult["unlinkedSigners"]
	/** Booking client — never offered Edit email on the roster. */
	bookingClientUserId?: string | null
	/** Session guest_signer participant user ids (invited, not the booking client). */
	invitedGuestUserIds?: readonly string[]
	/** Session guest_signer emails (normalized comparison is case-insensitive). */
	invitedGuestEmails?: readonly string[]
}) {
	const invites = pendingInvites ?? []
	const invited = React.useMemo(() => {
		const userIds = new Set(invitedGuestUserIds ?? [])
		const emails = new Set(
			(invitedGuestEmails ?? []).map(email => email.trim().toLowerCase()).filter(Boolean)
		)
		return { userIds, emails }
	}, [invitedGuestEmails, invitedGuestUserIds])
	if (!signers.length && !invites.length) return null

	if (compact) {
		return (
			<ul className="space-y-1.5">
				{signers.map(s => (
					<li
						key={s.userId ?? `${s.email}-${s.sequence}`}
						className="flex items-center justify-between gap-2 text-xs"
					>
						<span className="min-w-0 truncate">
							<span className="font-medium">{s.displayName}</span>
							<span className="text-muted-foreground">
								{" "}
								· #{s.sequence} {roleLabel(s.role)}
								{appearanceLabel(s.appearanceMode) ? ` · ${appearanceLabel(s.appearanceMode)}` : ""}
							</span>
						</span>
						<Badge
							variant={statusBadgeVariant(s.status)}
							className={cn("shrink-0 text-[0.625rem]", s.status === "signed" && "bg-green-600")}
						>
							{statusLabel(s)}
						</Badge>
					</li>
				))}
			</ul>
		)
	}

	return (
		<div className="border-border bg-muted/30 space-y-2 rounded-md border p-2.5">
			<p className="text-muted-foreground text-[0.625rem] font-medium tracking-wide uppercase">
				Signers
			</p>
			<ul className="space-y-1.5">
				{signers.map(s => {
					// Prefer guest_signer matches from the session invite list. If that
					// list has not loaded yet, still offer Edit for anyone who is not
					// the booking client or the notary (invited guests like Ricardo).
					const invitedKnown = invited.userIds.size > 0 || invited.emails.size > 0
					const showEditEmail =
						Boolean(correction) &&
						s.role !== "notary" &&
						s.userId !== bookingClientUserId &&
						(!invitedKnown || isInvitedGuestSigner(s, invited))
					return (
						<li
							key={s.userId ?? `${s.email}-${s.sequence}`}
							className="bg-background flex items-center justify-between gap-2 rounded border px-2.5 py-2"
						>
							<div className="min-w-0 flex-1">
								<p className="truncate text-xs font-medium">{s.displayName}</p>
								<p className="text-muted-foreground truncate text-[0.625rem]">
									#{s.sequence} · {roleLabel(s.role)}
									{appearanceLabel(s.appearanceMode)
										? ` · ${appearanceLabel(s.appearanceMode)}`
										: ""}
								</p>
								{s.email ? (
									<p className="text-foreground/80 truncate text-[0.625rem]" title={s.email}>
										{s.email}
									</p>
								) : null}
							</div>
							<div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center">
								{showEditEmail && correction ? (
									<CorrectSignerEmailAction
										signer={s}
										context={correction}
										meeting={meeting}
									/>
								) : null}
								<Badge
									variant={statusBadgeVariant(s.status)}
									className={cn(
										"shrink-0 text-[0.625rem]",
										s.status === "signed" && "bg-green-600"
									)}
								>
									{statusLabel(s)}
								</Badge>
							</div>
						</li>
					)
				})}
			</ul>
			{correction && invites.length > 0 ? (
				<>
					<p className="text-muted-foreground pt-1 text-[0.625rem] font-medium tracking-wide uppercase">
						Invited (no account yet)
					</p>
					<PendingInviteRows invites={invites} correction={correction} meeting={meeting} />
				</>
			) : null}
		</div>
	)
})
