"use client"

import * as React from "react"
import { UserMultiple02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { SignerManagementModal } from "@/features/appointments/components/meeting/document/signer-management-modal"
import type { SignerAppearance, SignerRole } from "@/features/appointments/components/meeting/document/meeting-signer-types"

import {
	addSignerCapForIenReviewParties,
	buildIenReviewSetQuoteSignersInput,
	buildIenReviewSignerParticipants,
	formatIenReviewPartySummary,
	selectedIenReviewUserIdsFromSignatories,
	signerRolesFromIenReviewParticipants,
	type IenReviewEnpIdentity,
	type IenReviewSetQuoteSignersInput,
	type IenReviewUploadParty,
} from "../lib/ien-review-add-signers"

type IenReviewAddSignersControlProps = {
	parties: IenReviewUploadParty[]
	party0Email?: string | null
	enp: IenReviewEnpIdentity
	savedEmails: string[]
	signersConfirmedAt?: string | null
	/** When true, stop nudging the ENP to plot again. */
	plotDone?: boolean
	disabled?: boolean
	saving?: boolean
	onSave: (input: IenReviewSetQuoteSignersInput) => void | Promise<void>
}

export function IenReviewAddSignersControl({
	parties,
	party0Email,
	enp,
	savedEmails,
	signersConfirmedAt,
	plotDone = false,
	disabled = false,
	saving = false,
	onSave,
}: IenReviewAddSignersControlProps) {
	const [isOpen, setIsOpen] = React.useState(false)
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
		[enp.userId, onSave, participants]
	)

	if (!parties.length) return null

	return (
		<div className="space-y-2">
			<p className="text-muted-foreground text-[0.6875rem] leading-snug">
				{formatIenReviewPartySummary(parties)}. Check the parties to include on the plot.
				Checked parties who still need to sign are Signers. Checked presigned parties are
				added as Viewers. Unchecked parties are not included.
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
					{plotDone
						? "Signers saved. Checked parties who still need to sign are Signers, checked already-signed parties are Viewers, unchecked parties are not included, and you sign last."
						: "Signers saved. Plot signature to place fields — checked parties who still need to sign are Signers, checked already-signed parties are Viewers, unchecked parties are not included, and you sign last."}
				</p>
			) : (
				<p className="text-muted-foreground text-[0.6875rem] leading-snug">
					Add or confirm signers first, then plot signature fields.
				</p>
			)}
			<SignerManagementModal
				participants={participants}
				signerUserIds={signerUserIds}
				signerRoles={signerRoles}
				sessionMode="in_person"
				clientUserId={clientUserId}
				maxSignerCount={maxSignerCount}
				sessionSignerCap={participants.length}
				isOpen={isOpen}
				onOpenChange={setIsOpen}
				isEnp
				onSignersChange={handleSignersChange}
			/>
		</div>
	)
}
