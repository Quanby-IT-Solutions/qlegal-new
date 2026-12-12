"use client"

import * as React from "react"
import { UserMultiple02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { SignerManagementModal } from "@/features/appointments/components/meeting/document/signer-management-modal"
import type { SignerAppearance, SignerRole } from "@/features/appointments/components/meeting/document/meeting-signer-types"

import {
	addSignerCapForIenReviewParties,
	buildIenReviewSetQuoteSignersInput,
	buildIenReviewSignerParticipants,
	formatIenReviewPartySummary,
	ienReviewSignerRosterRows,
	selectedIenReviewUserIdsFromSignatories,
	signerRolesFromIenReviewParticipants,
	type IenReviewEnpIdentity,
	type IenReviewSetQuoteSignersInput,
	type IenReviewUploadParty,
} from "../lib/ien-review-add-signers"
import { IenSheetChip } from "./mobile/ien-peek-sheet"

type IenReviewAddSignersControlProps = {
	parties: IenReviewUploadParty[]
	party0Email?: string | null
	enp: IenReviewEnpIdentity
	savedEmails: string[]
	signersConfirmedAt?: string | null
	disabled?: boolean
	saving?: boolean
	onSave: (input: IenReviewSetQuoteSignersInput) => void | Promise<void>
	/** Controlled signer sheet (mobile: the sticky Add signers footer opens it). */
	open?: boolean
	onOpenChange?: (open: boolean) => void
}

function rosterInitials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return "?"
	return (
		(parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")
	).toUpperCase()
}

export function IenReviewAddSignersControl({
	parties,
	party0Email,
	enp,
	savedEmails,
	signersConfirmedAt,
	disabled = false,
	saving = false,
	onSave,
	open: openProp,
	onOpenChange,
}: IenReviewAddSignersControlProps) {
	const isMobile = useIsMobile()
	const [openState, setOpenState] = React.useState(false)
	const isOpen = openProp ?? openState
	const setIsOpen = React.useCallback(
		(next: boolean) => {
			if (openProp === undefined) setOpenState(next)
			onOpenChange?.(next)
		},
		[onOpenChange, openProp]
	)
	const participants = React.useMemo(
		() => buildIenReviewSignerParticipants({ parties, party0Email, enp }),
		[parties, party0Email, enp]
	)
	const signerUserIds = React.useMemo(
		() =>
			selectedIenReviewUserIdsFromSignatories({
				participants,
				enpUserId: enp.userId,
				savedEmails,
			}),
		[participants, enp.userId, savedEmails]
	)
	const signerRoles = React.useMemo(
		() => signerRolesFromIenReviewParticipants(participants),
		[participants]
	)
	const maxSignerCount = addSignerCapForIenReviewParties({
		participants,
		enpUserId: enp.userId,
	})
	const clientUserId = participants.find(participant => participant.role === "client")?.userId

	const handleSignersChange = React.useCallback(
		async (
			userIds: string[],
			roles: Record<string, SignerRole>,
			_appearances: Record<string, SignerAppearance>
		) => {
			try {
				await onSave(
					buildIenReviewSetQuoteSignersInput({
						selectedUserIds: userIds,
						roles,
						participants,
						enpUserId: enp.userId,
					})
				)
				setIsOpen(false)
			} catch (error) {
				toast.error(getOrpcMutationErrorMessage(error, "Could not save signers."))
				throw error
			}
		},
		[enp.userId, onSave, participants, setIsOpen]
	)

	if (!parties.length) return null

	const modal = (
		<SignerManagementModal
			participants={participants}
			signerUserIds={signerUserIds}
			signerRoles={signerRoles}
			sessionMode="in_person"
			clientUserId={clientUserId}
			maxSignerCount={maxSignerCount}
			sessionSignerCap={participants.length}
			allowEnpOnly
			isOpen={isOpen}
			onOpenChange={setIsOpen}
			isEnp
			onSignersChange={handleSignersChange}
		/>
	)

	// Mobile: a read-only roster; Add signers lives in the sticky footer, which opens the sheet.
	if (isMobile) {
		const rows = ienReviewSignerRosterRows({
			participants,
			enpUserId: enp.userId,
			selectedUserIds: signerUserIds,
			signersConfirmed: Boolean(signersConfirmedAt),
		})
		return (
			<>
				{rows.length ? (
					<ul data-testid="ien-review-signer-roster" aria-label="Signers" className="border-t">
						{rows.map(row => (
							<li key={row.key} className="flex min-h-15 items-center gap-3 border-b py-2.5">
								<span
									aria-hidden
									className={cn(
										"flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-bold",
										row.viewer
											? "bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200"
											: "bg-primary/10 text-primary"
									)}
								>
									{rosterInitials(row.name)}
								</span>
								<div className="min-w-0 flex-1">
									<p className="truncate text-[15px] leading-snug font-semibold tracking-tight">
										{row.name}
									</p>
									<p className="text-muted-foreground truncate text-[13px] leading-snug">
										{row.sub}
									</p>
								</div>
								{row.viewer ? <IenSheetChip>Viewer</IenSheetChip> : null}
							</li>
						))}
					</ul>
				) : null}
				{modal}
			</>
		)
	}

	return (
		<div className="space-y-2">
			<p className="text-muted-foreground text-[0.6875rem] leading-snug">
				{formatIenReviewPartySummary(parties)}. Check only parties who still need to sign in
				session — those become Signers on the plot. Already-signed parties are included as
				viewers automatically.
			</p>
			<Button
				type="button"
				variant="outline"
				size="sm"
				className="h-9 w-full text-xs sm:w-auto"
				disabled={disabled || saving}
				onClick={() => setIsOpen(true)}
			>
				<HugeiconsIcon icon={UserMultiple02Icon} className="mr-1.5 size-3.5" strokeWidth={2} />
				Add Signers
			</Button>
			{signersConfirmedAt ? (
				<p className="text-muted-foreground text-[0.6875rem] leading-snug">
					Signers saved. Plot signature to place fields — parties who still need to sign
					are Signers, already-signed parties are viewers automatically, and you sign last.
				</p>
			) : (
				<p className="text-muted-foreground text-[0.6875rem] leading-snug">
					Add or confirm signers first, then plot signature fields.
				</p>
			)}
			{modal}
		</div>
	)
}
