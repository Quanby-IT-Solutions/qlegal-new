"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	ArrowLeft01Icon,
	ArrowRight01Icon,
	ArrowUp01Icon,
	Cancel01Icon,
	Mail01Icon,
	UserIcon,
	UserMultiple02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
	defaultSignerAppearance,
	HYBRID_MODE_LABEL,
	type SessionSignerSlot,
	type SignerAdmissionMode,
} from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { SheetContent } from "@/core/components/ui/sheet"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"
import { CorrectEmailButton } from "@/features/appointments/components/correct-email-button"
import { CorrectGuestInviteEmailDialog } from "@/features/appointments/components/correct-guest-invite-email-dialog"
import {
	InviteGuestDialog,
	type GuestInviteRole,
} from "@/features/appointments/components/meeting/invite-guest-dialog"

import {
	getFullName,
	type SignerAppearance,
	type SignerParticipant,
	type SignerRole,
} from "./meeting-signer-types"
import {
	countsTowardDocumentSignerCap,
	defaultLiveSignerUserIds,
	filterLiveRosterSignerUserIds,
	formatPresignedPartyBadge,
	isPresignedMeetingParty,
} from "./presigned-party"
import {
	buildSigningOrder,
	moveSigningOrder,
	pinnedFirstSignerId,
	type SigningOrderOptions,
} from "./signing-order"

type WizardStep = "invite" | "select" | "roles" | "order"

/**
 * Mobile sheet header Back. Order goes to Select when Roles was skipped (ENP only: no live
 * signer besides the notary), otherwise to Roles.
 */
export function signerWizardBackStep(
	step: WizardStep,
	args: { atSessionInviteCap: boolean; liveSignerCount: number }
): WizardStep | null {
	switch (step) {
		case "invite":
			return null
		case "select":
			return args.atSessionInviteCap ? null : "invite"
		case "roles":
			return "select"
		case "order":
			return args.liveSignerCount === 0 ? "select" : "roles"
	}
}

const WIZARD_STEP_TITLE: Record<WizardStep, string> = {
	invite: "Invite Witness or Principal",
	select: "Select Signers",
	roles: "Confirm Roles",
	order: "Set Signing Order",
}

/** Stable default: a fresh `{}` per render re-ran the open effect (and its setState) forever. */
const NO_SIGNER_APPEARANCES: Record<string, SignerAppearance> = {}

const SHEET_FOOTER_BUTTON = "h-12 w-full rounded-xl text-base font-semibold"

/** Desktop keeps the centered dialog; phones (< 768px) get a bottom sheet. */
function SignerWizardContent({ mobile, children }: { mobile: boolean; children: React.ReactNode }) {
	if (mobile) {
		return (
			<SheetContent
				side="bottom"
				showCloseButton={false}
				data-testid="signer-management-sheet"
				className="max-h-[92lvh] gap-4 overflow-y-auto overscroll-contain rounded-t-[20px] px-4 pt-0 pb-0"
			>
				{children}
			</SheetContent>
		)
	}
	return <DialogContent className="max-w-lg gap-5 p-6 sm:max-w-xl">{children}</DialogContent>
}

function lockedRoleFromUploadOrInvite(p: SignerParticipant | undefined): SignerRole | undefined {
	if (p?.intendedSignerRole === "witness" || p?.intendedSignerRole === "principal") {
		return p.intendedSignerRole
	}
	return undefined
}

function defaultRoleForParticipant(
	p: SignerParticipant | undefined,
	existing?: SignerRole
): SignerRole {
	// Upload / invite role wins — ENP must not reclassify a party already set as witness or principal.
	const locked = lockedRoleFromUploadOrInvite(p)
	if (locked) return locked
	if (existing) return existing
	return "principal"
}

function resolveAppearanceForParticipant(
	p: SignerParticipant | undefined,
	args: {
		existing?: SignerAppearance
		sessionMode?: "remote" | "in_person" | "hybrid"
		clientUserId?: string
		clientAppearanceMode?: "in_person" | "remote" | null
	}
): SignerAppearance {
	if (args.existing) return args.existing
	if (p?.appearanceMode === "in_person" || p?.appearanceMode === "remote") {
		return p.appearanceMode
	}
	if (args.sessionMode === "in_person") return "in_person"
	if (args.sessionMode === "hybrid") {
		return defaultSignerAppearance({
			sessionMode: "hybrid",
			isAppointmentClient: Boolean(
				p && (p.role === "client" || (args.clientUserId && p.userId === args.clientUserId))
			),
			clientPreferredAppearance: args.clientAppearanceMode,
		})
	}
	return "remote"
}

export type SignerManagementModalProps = {
	/** When omitted (IEN prepare before an appointment), skip the invite step and use the provided roster. */
	appointmentId?: string
	participants: SignerParticipant[]
	signerUserIds: string[]
	signerRoles: Record<string, SignerRole>
	signerAppearances?: Record<string, SignerAppearance>
	sessionMode?: "remote" | "in_person" | "hybrid"
	clientUserId?: string
	/** Hybrid: booking principal appearance preference from upload. */
	clientAppearanceMode?: "in_person" | "remote" | null
	/** Max signers for this document (includes notary), from the quote. */
	maxSignerCount?: number
	/** Max participants for the session (includes notary and principal), from the quote. */
	sessionSignerCap?: number
	/** A pre-signed document may be sealed by the ENP alone when no live party remains. */
	allowEnpOnly?: boolean
	signerAdmissionMode?: SignerAdmissionMode
	/** Seat times from the quote. Selection order pairs people to these seats. */
	sessionSignerSlots?: SessionSignerSlot[]
	isOpen: boolean
	onOpenChange: (open: boolean) => void
	isEnp: boolean
	onSignersChange: (
		userIds: string[],
		roles: Record<string, SignerRole>,
		appearances: Record<string, SignerAppearance>
	) => void | Promise<void>
}

export const SignerManagementModal = React.memo(function SignerManagementModal({
	appointmentId,
	participants,
	signerUserIds,
	signerRoles,
	signerAppearances = NO_SIGNER_APPEARANCES,
	sessionMode,
	clientUserId,
	clientAppearanceMode,
	maxSignerCount = 99,
	sessionSignerCap = 99,
	allowEnpOnly = false,
	signerAdmissionMode,
	sessionSignerSlots,
	isOpen,
	onOpenChange,
	isEnp,
	onSignersChange,
}: SignerManagementModalProps) {
	const [step, setStep] = React.useState<WizardStep>("invite")
	const [selectedUserIds, setSelectedUserIds] = React.useState<string[]>([])
	const [roles, setRoles] = React.useState<Record<string, SignerRole>>({})
	const [appearances, setAppearances] = React.useState<Record<string, SignerAppearance>>({})
	const [orderedUserIds, setOrderedUserIds] = React.useState<string[]>([])
	const [saving, setSaving] = React.useState(false)
	const [inviteDialogOpen, setInviteDialogOpen] = React.useState(false)
	const [inviteDefaultRole, setInviteDefaultRole] = React.useState<GuestInviteRole>("witness")
	const [inviteLockRole, setInviteLockRole] = React.useState(false)
	const [correctInviteEmail, setCorrectInviteEmail] = React.useState<string | null>(null)
	const queryClient = useQueryClient()
	const wasOpenRef = React.useRef(false)
	const isMobile = useIsMobile()

	const enpUserId = React.useMemo(
		() => participants.find(p => p.role === "enp")?.userId,
		[participants]
	)
	const canInviteParticipants = Boolean(appointmentId)
	const atSessionInviteCap = !canInviteParticipants || participants.length >= sessionSignerCap
	// "I'm not a signer" on this document: the uploader is not a choice in Select Signers.
	const selectableParticipants = React.useMemo(
		() => participants.filter(p => !p.documentUploaderRequesterOnly),
		[participants]
	)
	const requesterOnlyUploaderHidden = selectableParticipants.length < participants.length
	const orderOptions = React.useMemo<SigningOrderOptions>(
		() => ({ enpUserId, uploaderUserId: clientUserId, sessionMode }),
		[enpUserId, clientUserId, sessionMode]
	)
	const queuedAdmission = signerAdmissionMode === "queued_1to1"
	const scheduleOrderOptions = React.useCallback(
		(roleMap: Record<string, SignerRole>): SigningOrderOptions => ({
			...orderOptions,
			signerAdmissionMode,
			sessionSignerSlots,
			roleByUserId: roleMap,
		}),
		[orderOptions, signerAdmissionMode, sessionSignerSlots]
	)

	React.useEffect(() => {
		if (!isOpen) {
			wasOpenRef.current = false
			return
		}
		const justOpened = !wasOpenRef.current
		wasOpenRef.current = true

		if (justOpened && appointmentId) {
			void queryClient.invalidateQueries({
				// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
				queryKey: (orpc as any).session.listMeetingSignerParticipants.key(),
			})
		}

		const seedRoles = (prev: Record<string, SignerRole> = {}) => {
			const seededRoles: Record<string, SignerRole> = { ...prev }
			for (const p of participants) {
				if (p.userId === enpUserId) continue
				const locked = lockedRoleFromUploadOrInvite(p)
				if (locked) {
					seededRoles[p.userId] = locked
				}
			}
			return seededRoles
		}
		const seedAppearances = (prev: Record<string, SignerAppearance> = {}) => {
			const seededAppearances: Record<string, SignerAppearance> = { ...prev }
			for (const p of participants) {
				if (p.userId === enpUserId) continue
				if (!seededAppearances[p.userId] && p.appearanceMode) {
					seededAppearances[p.userId] = p.appearanceMode
				}
			}
			return seededAppearances
		}

		if (!justOpened) {
			setRoles(seedRoles)
			setAppearances(seedAppearances)
			return
		}

		setStep(atSessionInviteCap ? "select" : "invite")
		setInviteDialogOpen(false)
		// Live signers only — pre_signed parties are auto-included as viewers on save.
		const initialSelected = defaultLiveSignerUserIds({
			participants,
			enpUserId,
			existingUserIds: signerUserIds,
			maxSignerCount,
		})
		setSelectedUserIds(initialSelected)
		setRoles(seedRoles(signerRoles))
		setAppearances(seedAppearances(signerAppearances))
		setOrderedUserIds(buildSigningOrder(initialSelected, orderOptions))
	}, [
		isOpen,
		signerUserIds,
		signerRoles,
		signerAppearances,
		enpUserId,
		orderOptions,
		participants,
		queryClient,
		atSessionInviteCap,
		appointmentId,
		maxSignerCount,
	])

	const selectedNonEnp = React.useMemo(
		() =>
			selectedUserIds.filter(id => {
				if (id === enpUserId) return false
				const party = participants.find(p => p.userId === id)
				return !isPresignedMeetingParty(party)
			}),
		[selectedUserIds, enpUserId, participants]
	)

	const openInvite = React.useCallback((role: GuestInviteRole, lock: boolean) => {
		setInviteDefaultRole(role)
		setInviteLockRole(lock)
		setInviteDialogOpen(true)
	}, [])

	const toggleUser = React.useCallback(
		(userId: string, checked: boolean) => {
			// ENP/notary is always included and cannot be removed from the signing list.
			if (enpUserId && userId === enpUserId) return
			const party = participants.find(p => p.userId === userId)
			if (party?.pendingJoin) return
			// Pre-signed parties are auto-viewers — Add Signers is only for in-session signers.
			if (isPresignedMeetingParty(party)) return
			setSelectedUserIds(prev => {
				if (checked) {
					if (prev.includes(userId)) return prev
					const next = [...prev, userId]
					const counted = next.filter(id => {
						const row = participants.find(p => p.userId === id)
						return countsTowardDocumentSignerCap(row ?? { userId: id }, enpUserId)
					})
					const total =
						enpUserId && !counted.includes(enpUserId) ? counted.length + 1 : counted.length
					if (total > maxSignerCount) {
						toast.error(
							`This document allows up to ${maxSignerCount} signers (set when you sent the quote).`
						)
						return prev
					}
					return next
				}
				return prev.filter(id => id !== userId)
			})
		},
		[enpUserId, participants, maxSignerCount]
	)

	const goNextFromSelect = React.useCallback(() => {
		const liveOnly = selectedUserIds.filter(id => {
			if (enpUserId && id === enpUserId) return true
			const party = participants.find(p => p.userId === id)
			if (party?.documentUploaderRequesterOnly) return false
			return !isPresignedMeetingParty(party)
		})
		const withEnp = enpUserId && !liveOnly.includes(enpUserId) ? [...liveOnly, enpUserId] : liveOnly
		const nonEnp = withEnp.filter(id => id !== enpUserId)
		if (withEnp.length === 0) {
			toast.error("Select at least one signer.")
			return
		}
		if (nonEnp.some(id => participants.find(p => p.userId === id)?.pendingJoin)) {
			toast.error("Wait until invited people join (or have an account) before assigning them.")
			return
		}
		if (nonEnp.length === 0 && !allowEnpOnly) {
			toast.error("Select at least one signer besides the ENP (notary).")
			return
		}
		setSelectedUserIds(withEnp)
		const nextRoles: Record<string, SignerRole> = { ...roles }
		for (const id of nonEnp) {
			const p = participants.find(x => x.userId === id)
			nextRoles[id] = defaultRoleForParticipant(p, nextRoles[id])
		}
		setRoles(nextRoles)
		const nextOrder = buildSigningOrder(withEnp, scheduleOrderOptions(nextRoles))
		setOrderedUserIds(nextOrder)
		setStep(allowEnpOnly && nonEnp.length === 0 ? "order" : "roles")
	}, [allowEnpOnly, selectedUserIds, roles, enpUserId, participants, scheduleOrderOptions])

	const goNextFromRoles = React.useCallback(() => {
		setOrderedUserIds(buildSigningOrder(selectedUserIds, scheduleOrderOptions(roles)))
		setStep("order")
	}, [roles, scheduleOrderOptions, selectedUserIds])

	const moveOrder = React.useCallback(
		(index: number, direction: -1 | 1) => {
			setOrderedUserIds(prev =>
				moveSigningOrder(prev, index, direction, scheduleOrderOptions(roles))
			)
		},
		[roles, scheduleOrderOptions]
	)

	const handleSave = React.useCallback(async () => {
		const rawOrdered = queuedAdmission
			? selectedUserIds
			: buildSigningOrder(orderedUserIds, orderOptions)
		const ordered = filterLiveRosterSignerUserIds({
			userIds: rawOrdered,
			participants,
			enpUserId,
		})
		const dropped = rawOrdered.filter(userId => !ordered.includes(userId))
		if (dropped.length > 0) {
			const labels = dropped.map(userId => {
				const p = participants.find(x => x.userId === userId)
				if (p?.pendingJoin) return p.email || "an invited person who has not joined yet"
				if (p && isPresignedMeetingParty(p)) {
					return `${getFullName(p)} (pre-signed; included as a viewer automatically)`
				}
				return p ? `${getFullName(p)} (${p.email})` : "someone who is not in this meeting"
			})
			toast.message(
				labels.length === 1
					? `Skipped ${labels[0]} — only meeting participants can be live signers.`
					: `Skipped people who are not live meeting participants: ${labels.join(", ")}.`
			)
		}
		if (!ordered.length) {
			toast.error("Signing order is empty.")
			return
		}
		if (!queuedAdmission && enpUserId && ordered[ordered.length - 1] !== enpUserId) {
			toast.error("The notary must sign last.")
			return
		}
		const finalRoles: Record<string, SignerRole> = {}
		for (const userId of ordered) {
			if (userId === enpUserId) {
				finalRoles[userId] = "principal"
			} else {
				const p = participants.find(x => x.userId === userId)
				finalRoles[userId] = defaultRoleForParticipant(p, roles[userId])
			}
		}
		const finalAppearances: Record<string, SignerAppearance> = {}
		for (const userId of ordered) {
			if (userId === enpUserId) continue
			const p = participants.find(x => x.userId === userId)
			finalAppearances[userId] = resolveAppearanceForParticipant(p, {
				existing: appearances[userId],
				sessionMode,
				clientUserId,
				clientAppearanceMode,
			})
		}
		setSaving(true)
		try {
			await onSignersChange(ordered, finalRoles, finalAppearances)
			onOpenChange(false)
			toast.success("Signers assigned")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not save signers."))
		} finally {
			setSaving(false)
		}
	}, [
		orderedUserIds,
		orderOptions,
		queuedAdmission,
		selectedUserIds,
		roles,
		appearances,
		enpUserId,
		clientUserId,
		clientAppearanceMode,
		sessionMode,
		onSignersChange,
		onOpenChange,
		participants,
	])

	const orderRows = React.useMemo(() => {
		return orderedUserIds
			.map(id => participants.find(p => p.userId === id))
			.filter((p): p is SignerParticipant => Boolean(p))
	}, [orderedUserIds, participants])

	const isHybrid = sessionMode === "hybrid"
	const showSignerAppearancePickers =
		sessionMode === "hybrid" || sessionMode === "in_person"
	const pinnedFirstId = React.useMemo(
		() => pinnedFirstSignerId(orderedUserIds, orderOptions),
		[orderedUserIds, orderOptions]
	)

	const mobileBackStep = signerWizardBackStep(step, {
		atSessionInviteCap,
		liveSignerCount: selectedNonEnp.length,
	})
	const mobilePrimary =
		step === "invite"
			? { label: "Continue", onClick: () => setStep("select") }
			: step === "select"
				? { label: "Next", onClick: goNextFromSelect }
				: step === "roles"
					? { label: "Next", onClick: goNextFromRoles }
					: { label: "Save", onClick: () => void handleSave() }

	const stepTitle =
		step === "invite"
			? "Invite Witness or Principal"
			: step === "select"
				? "Select Signers"
				: step === "roles"
					? "Confirm Roles"
					: "Set Signing Order"

	const stepDescription =
		step === "invite"
			? atSessionInviteCap
				? `This session is capped at ${sessionSignerCap} participants from your quote. Select who signs this document.`
				: "Invite anyone who must sign as Witness or Principal before you select them on this document."
			: step === "select"
				? allowEnpOnly
					? `Select who still needs to sign in this session, or leave ENP only to seal (up to ${maxSignerCount} signers). Already-signed parties are included as viewers automatically.`
					: `Choose who must sign this instrument in session (up to ${maxSignerCount} signers including the notary). Already-signed parties are included as viewers automatically.`
				: step === "roles"
					? showSignerAppearancePickers
						? "Roles from document upload or invite stay locked. Assign each signer IEN (in person) or REN (video)."
						: "Roles from document upload or invite stay locked as Witness or Principal. Only unset roles can be chosen here (ENP signs as notary)."
					: queuedAdmission
						? "Signing order follows each person's schedule. The earliest client or witness signs first. The notary always signs last."
						: pinnedFirstId
							? "Order determines signing sequence. The uploader always signs first and the notary always signs last."
							: "Order determines signing sequence. The notary always signs last."

	return (
		<>
			<Dialog
				open={isOpen}
				onOpenChange={open => {
					if (!open) setInviteDialogOpen(false)
					onOpenChange(open)
				}}
				disablePointerDismissal
			>
				<SignerWizardContent mobile={isMobile}>
					{isMobile ? (
						<>
							<DialogHeader className="bg-popover sticky top-0 z-10 -mx-4 gap-0 border-b px-4 pb-2">
								<div aria-hidden className="flex h-6 shrink-0 items-center justify-center pt-2">
									<span className="bg-foreground/80 h-1.5 w-10 rounded-full" />
								</div>
								<div className="flex min-h-11 items-center gap-1">
									{mobileBackStep ? (
										<Button
											type="button"
											variant="ghost"
											size="icon"
											className="-ml-2 size-10 shrink-0"
											aria-label={`Back to ${WIZARD_STEP_TITLE[mobileBackStep]}`}
											onClick={() => setStep(mobileBackStep)}
										>
											<HugeiconsIcon icon={ArrowLeft01Icon} className="size-5" strokeWidth={2} />
										</Button>
									) : null}
									<DialogTitle className="flex min-w-0 flex-1 items-center gap-2.5 text-lg font-semibold tracking-tight">
										{mobileBackStep ? null : (
											<HugeiconsIcon
												icon={UserMultiple02Icon}
												className="size-5 shrink-0"
												strokeWidth={2}
											/>
										)}
										<span className="truncate">{stepTitle}</span>
									</DialogTitle>
									{step === "invite" || step === "select" ? (
										<Button
											type="button"
											variant="ghost"
											size="icon"
											className="-mr-2 size-10 shrink-0"
											aria-label="Close"
											onClick={() => {
												setInviteDialogOpen(false)
												onOpenChange(false)
											}}
										>
											<HugeiconsIcon icon={Cancel01Icon} className="size-5" strokeWidth={2} />
										</Button>
									) : null}
								</div>
							</DialogHeader>
							{step === "select" ? null : (
								<DialogDescription className="text-sm leading-snug">
									{stepDescription}
								</DialogDescription>
							)}
						</>
					) : (
						<DialogHeader>
							<DialogTitle className="flex items-center gap-2.5 text-base">
								<HugeiconsIcon icon={UserMultiple02Icon} className="size-5" strokeWidth={2} />
								{stepTitle}
							</DialogTitle>
							<DialogDescription className="text-sm">{stepDescription}</DialogDescription>
						</DialogHeader>
					)}

					{step === "invite" && !atSessionInviteCap ? (
						<div className="space-y-3">
							<Alert className="border-primary/30 bg-primary/5">
								<AlertTitle className="text-sm">Set the role when you invite</AlertTitle>
								<AlertDescription className="text-muted-foreground text-xs leading-relaxed">
									Choose Witness or Principal on the invite so Assign Roles is already correct —
									this avoids mis-assigning roles later.
								</AlertDescription>
							</Alert>
							<div className="grid gap-2 sm:grid-cols-2">
								<Button
									type="button"
									variant="outline"
									className="h-auto flex-col items-start gap-1 px-4 py-3 text-left"
									onClick={() => openInvite("witness", true)}
								>
									<span className="flex items-center gap-2 text-sm font-semibold">
										<HugeiconsIcon icon={Mail01Icon} className="size-4" strokeWidth={2} />
										Invite Witness
									</span>
									<span className="text-muted-foreground text-xs font-normal">
										Opens invite form with role set to Witness
									</span>
								</Button>
								<Button
									type="button"
									variant="outline"
									className="h-auto flex-col items-start gap-1 px-4 py-3 text-left"
									onClick={() => openInvite("principal", true)}
								>
									<span className="flex items-center gap-2 text-sm font-semibold">
										<HugeiconsIcon icon={Mail01Icon} className="size-4" strokeWidth={2} />
										Invite Principal
									</span>
									<span className="text-muted-foreground text-xs font-normal">
										Opens invite form with role set to Principal
									</span>
								</Button>
							</div>
							<p className="text-muted-foreground text-xs leading-relaxed">
								Already invited everyone you need? Continue to select who signs this document.
								Invited people appear in the next step immediately, including hybrid in-person
								guests who have not joined the video room yet.
							</p>
						</div>
					) : null}

					{step === "select" ? (
						<div className="space-y-3">
							{allowEnpOnly ? (
								<Alert className="border-border bg-muted/40">
									<AlertTitle className="text-sm">Pre-signed document</AlertTitle>
									<AlertDescription className="text-muted-foreground text-xs leading-relaxed">
										Check only parties who still need to sign in this session. Already-signed
										parties are included as viewers automatically. The ENP can seal alone when
										nobody else needs to sign.
									</AlertDescription>
								</Alert>
							) : !canInviteParticipants ? (
								<Alert className="border-border bg-muted/40">
									<AlertTitle className="text-sm">Parties from this document</AlertTitle>
									<AlertDescription className="text-muted-foreground text-xs leading-relaxed">
										Check only parties who still need to sign in this session — those are the
										Signers on the plot. Already-signed parties are included as viewers
										automatically and do not need to be checked. The notary always signs last.
									</AlertDescription>
								</Alert>
							) : !atSessionInviteCap ? (
								<Alert className="border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-50">
									<AlertTitle className="text-sm">Need someone who is missing?</AlertTitle>
									<AlertDescription className="text-xs leading-relaxed text-amber-950/90 dark:text-amber-50/90">
										Go back to invite them as Witness or Principal. Invited people appear here
										immediately. If they do not have an account yet, they are listed as waiting to
										join and cannot be assigned until then.
									</AlertDescription>
								</Alert>
							) : (
								<Alert className="border-border bg-muted/40">
									<AlertTitle className="text-sm">Signer count is locked</AlertTitle>
									<AlertDescription className="text-muted-foreground text-xs leading-relaxed">
										Participant count was set when you sent the quote. You cannot invite additional
										signers during the session.
									</AlertDescription>
								</Alert>
							)}
							{requesterOnlyUploaderHidden ? (
								<p className="text-muted-foreground text-xs leading-relaxed">
									The uploader ticked &quot;I&apos;m not a signer&quot; on this document, so they are
									not listed as a signer here.
								</p>
							) : null}
							<div className="border-border max-h-[28rem] space-y-1 overflow-y-auto rounded-lg border p-2">
								{selectableParticipants.map(p => {
									const isEnpParticipant = Boolean(enpUserId && p.userId === enpUserId)
									const pending = Boolean(p.pendingJoin)
									const isPresigned = isPresignedMeetingParty(p)
									// Presigned viewers show checked (included) but stay locked — light blue
									// vs the ENP's dark primary so they are not mistaken for live signers.
									const checked =
										!pending &&
										(isPresigned || isEnpParticipant || selectedUserIds.includes(p.userId))
									const inviteRole = p.intendedSignerRole
									const rowLocked = isEnpParticipant || pending || isPresigned
									return (
										<label
											key={p.userId}
											className={cn(
												"hover:bg-muted/50 flex cursor-pointer items-center gap-3 rounded-md px-3 py-3",
												checked && !isPresigned && "bg-muted/60",
												isPresigned && "bg-sky-50 dark:bg-sky-950/30",
												rowLocked && "cursor-default",
												pending && "opacity-80"
											)}
										>
											<Checkbox
												checked={checked}
												disabled={rowLocked}
												className={
													isPresigned
														? "disabled:opacity-100 data-checked:border-sky-400 data-checked:bg-sky-200 data-checked:text-sky-800 dark:data-checked:border-sky-500 dark:data-checked:bg-sky-800/60 dark:data-checked:text-sky-100"
														: undefined
												}
												onCheckedChange={v => toggleUser(p.userId, v === true)}
											/>
											<HugeiconsIcon
												icon={UserIcon}
												className="text-muted-foreground size-5 shrink-0"
												strokeWidth={2}
											/>
											<div className="min-w-0 flex-1">
												<p className="truncate text-sm font-medium">{getFullName(p)}</p>
												<p className="text-muted-foreground truncate text-xs">{p.email}</p>
												{p.onUploadList ? (
													<p className="mt-1 flex flex-wrap items-center gap-1.5">
														<span className="border-primary/30 bg-primary/10 text-primary rounded-full border px-2 py-0.5 text-[0.6875rem] leading-tight font-medium">
															From upload
														</span>
														{pending ? (
															<span className="text-muted-foreground text-[0.6875rem]">
																Invited, waiting to join
															</span>
														) : null}
													</p>
												) : null}
											</div>
											{showSignerAppearancePickers && !isEnpParticipant && !isPresigned ? (
												<span className="bg-muted text-foreground shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium">
													{
														HYBRID_MODE_LABEL[
															resolveAppearanceForParticipant(p, {
																existing: appearances[p.userId],
																sessionMode,
																clientUserId,
																clientAppearanceMode,
															})
														]
													}
												</span>
											) : null}
											{(() => {
												const presigned = formatPresignedPartyBadge(p)
												return presigned ? (
													<span className="shrink-0 rounded-full border border-sky-200 bg-sky-100 px-2 py-0.5 text-left text-[0.6875rem] leading-tight font-medium text-sky-900 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-100">
														<span className="block">{presigned.label}</span>
														{presigned.detail ? (
															<span className="block font-normal opacity-80">
																{presigned.detail}
															</span>
														) : null}
														<span className="mt-0.5 block font-normal opacity-80">
															Viewer (auto)
														</span>
													</span>
												) : null
											})()}
											{isEnpParticipant ? (
												<span className="text-muted-foreground text-xs">ENP · signs last</span>
											) : isPresigned ? (
												<span className="text-xs text-sky-700 dark:text-sky-300">
													Already signed
												</span>
											) : pending || p.role === "guest_signer" ? (
												<span className="flex shrink-0 flex-col items-end gap-1">
													<span className="text-muted-foreground text-xs">
														{pending
															? inviteRole
																? `${inviteRole === "principal" ? "Principal" : "Witness"} · waiting to join`
																: "Invited · waiting to join"
															: inviteRole
																? `${inviteRole === "principal" ? "Principal" : "Witness"} · invited`
																: "Invited"}
													</span>
													{appointmentId ? (
														<span
															onClick={e => {
																e.preventDefault()
																e.stopPropagation()
															}}
															onKeyDown={e => e.stopPropagation()}
														>
															<CorrectEmailButton
																data-testid={`correct-guest-invite-select-${p.email}`}
																title={`Edit email for ${p.email}`}
																onClick={() => setCorrectInviteEmail(p.email)}
															/>
														</span>
													) : null}
												</span>
											) : inviteRole ? (
												<span className="text-muted-foreground text-xs capitalize">
													{inviteRole}
												</span>
											) : null}
										</label>
									)
								})}
							</div>
						</div>
					) : null}

					{step === "roles" ? (
						<div className="border-border max-h-[28rem] space-y-2 overflow-y-auto rounded-lg border p-3">
							{selectedNonEnp.map(userId => {
								const p = participants.find(x => x.userId === userId)
								if (!p) return null
								const lockedRole = lockedRoleFromUploadOrInvite(p)
								const roleValue = roles[userId] ?? defaultRoleForParticipant(p)
								return (
									<div
										key={userId}
										className="bg-muted/30 flex items-center justify-between gap-3 rounded-md border px-3 py-3"
									>
										<div className="min-w-0">
											<p className="truncate text-sm font-medium">{getFullName(p)}</p>
											<p className="text-muted-foreground truncate text-xs">{p.email}</p>
										</div>
										<div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row">
											{lockedRole ? (
												<span
													className="border-border bg-background text-foreground inline-flex h-9 w-[8.5rem] items-center justify-center rounded-md border px-3 text-sm font-medium capitalize"
													title="Role was set when this person was invited or listed on the uploaded document"
												>
													{lockedRole}
												</span>
											) : (
												<Select
													value={roleValue}
													onValueChange={v =>
														setRoles(prev => ({ ...prev, [userId]: v as SignerRole }))
													}
												>
													<SelectTrigger className="h-9 w-[8.5rem] text-sm capitalize">
														<SelectValue />
													</SelectTrigger>
													<SelectContent>
														<SelectItem value="principal">Principal</SelectItem>
														<SelectItem value="witness">Witness</SelectItem>
													</SelectContent>
												</Select>
											)}
											{showSignerAppearancePickers ? (
												<Select
													value={resolveAppearanceForParticipant(p, {
														existing: appearances[userId],
														sessionMode,
														clientUserId,
														clientAppearanceMode,
													})}
													onValueChange={v =>
														setAppearances(prev => ({
															...prev,
															[userId]: v as SignerAppearance,
														}))
													}
												>
													<SelectTrigger className="h-9 w-[9.5rem] text-sm">
														<SelectValue />
													</SelectTrigger>
													<SelectContent>
														<SelectItem value="in_person">IEN (in person)</SelectItem>
														<SelectItem value="remote">REN (video)</SelectItem>
													</SelectContent>
												</Select>
											) : null}
										</div>
									</div>
								)
							})}
						</div>
					) : null}

					{step === "order" ? (
						<div className="border-border max-h-[28rem] space-y-2 overflow-y-auto rounded-lg border p-3">
							{orderRows.map((p, index) => {
								const isNotary = Boolean(enpUserId && p.userId === enpUserId)
								const isPinnedFirst = p.userId === pinnedFirstId
								const roleLabel = isNotary
									? "notary"
									: (roles[p.userId] ?? defaultRoleForParticipant(p))
								const reorderableCount = enpUserId
									? Math.max(orderRows.length - 1, 0)
									: orderRows.length
								return (
									<div
										key={p.userId}
										className="bg-muted/30 flex items-center gap-3 rounded-md border px-3 py-3"
									>
										<span className="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
											{index + 1}
										</span>
										<div className="min-w-0 flex-1">
											<p className="truncate text-sm font-medium">{getFullName(p)}</p>
											<p className="text-muted-foreground truncate text-xs">
												{p.email} · {roleLabel}
												{isNotary ? " · always last" : ""}
												{queuedAdmission && index === 0 && !isNotary ? " · signs first" : ""}
												{!queuedAdmission && isPinnedFirst ? " · uploader · always first" : ""}
											</p>
										</div>
										{isEnp && !queuedAdmission && !isNotary && !isPinnedFirst ? (
											<div className="flex shrink-0 flex-col">
												<Button
													type="button"
													variant="ghost"
													size="icon"
													className="size-8"
													disabled={index === 0 || (Boolean(pinnedFirstId) && index === 1)}
													onClick={() => moveOrder(index, -1)}
													aria-label="Move up"
												>
													<HugeiconsIcon icon={ArrowUp01Icon} className="size-4" strokeWidth={2} />
												</Button>
												<Button
													type="button"
													variant="ghost"
													size="icon"
													className="size-8"
													disabled={index >= reorderableCount - 1}
													onClick={() => moveOrder(index, 1)}
													aria-label="Move down"
												>
													<HugeiconsIcon
														icon={ArrowDown01Icon}
														className="size-4"
														strokeWidth={2}
													/>
												</Button>
											</div>
										) : isNotary || isPinnedFirst ? (
											<span className="text-muted-foreground shrink-0 text-[0.625rem] font-medium tracking-wide uppercase">
												Fixed
											</span>
										) : null}
									</div>
								)
							})}
						</div>
					) : null}

					{isMobile ? (
						<div
							data-testid="signer-management-sheet-footer"
							className="bg-popover sticky bottom-0 z-10 -mx-4 mt-auto grid shrink-0 grid-cols-2 gap-2.5 border-t px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
						>
							<Button
								type="button"
								variant="outline"
								className={SHEET_FOOTER_BUTTON}
								onClick={() => onOpenChange(false)}
							>
								Cancel
							</Button>
							<Button
								type="button"
								className={SHEET_FOOTER_BUTTON}
								disabled={step === "order" && saving}
								onClick={mobilePrimary.onClick}
							>
								{mobilePrimary.label}
								{step === "order" ? null : <span aria-hidden>›</span>}
							</Button>
						</div>
					) : (
						<DialogFooter className="gap-3 sm:justify-between">
							{step === "invite" ? (
								<>
									<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
										Cancel
									</Button>
									<Button type="button" onClick={() => setStep("select")}>
										Continue to Select Signers
										<HugeiconsIcon
											icon={ArrowRight01Icon}
											className="ml-1 size-4"
											strokeWidth={2}
										/>
									</Button>
								</>
							) : null}
							{step === "select" ? (
								<>
									{atSessionInviteCap ? (
										<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
											Cancel
										</Button>
									) : (
										<Button type="button" variant="outline" onClick={() => setStep("invite")}>
											<HugeiconsIcon
												icon={ArrowLeft01Icon}
												className="mr-1 size-4"
												strokeWidth={2}
											/>
											Back
										</Button>
									)}
									<Button type="button" onClick={goNextFromSelect}>
										Next
										<HugeiconsIcon
											icon={ArrowRight01Icon}
											className="ml-1 size-4"
											strokeWidth={2}
										/>
									</Button>
								</>
							) : null}
							{step === "roles" ? (
								<>
									<Button type="button" variant="outline" onClick={() => setStep("select")}>
										<HugeiconsIcon icon={ArrowLeft01Icon} className="mr-1 size-4" strokeWidth={2} />
										Back
									</Button>
									<Button type="button" onClick={goNextFromRoles}>
										Next
										<HugeiconsIcon
											icon={ArrowRight01Icon}
											className="ml-1 size-4"
											strokeWidth={2}
										/>
									</Button>
								</>
							) : null}
							{step === "order" ? (
								<>
									<Button type="button" variant="outline" onClick={() => setStep("roles")}>
										<HugeiconsIcon icon={ArrowLeft01Icon} className="mr-1 size-4" strokeWidth={2} />
										Back
									</Button>
									<div className="flex gap-2">
										<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
											Cancel
										</Button>
										<Button type="button" disabled={saving} onClick={() => void handleSave()}>
											Save
										</Button>
									</div>
								</>
							) : null}
						</DialogFooter>
					)}
				</SignerWizardContent>
			</Dialog>

			{appointmentId ? (
				<InviteGuestDialog
					appointmentId={appointmentId}
					open={inviteDialogOpen}
					onOpenChange={setInviteDialogOpen}
					defaultRole={inviteDefaultRole}
					lockRole={inviteLockRole}
					sessionMode={sessionMode}
					title={inviteDefaultRole === "principal" ? "Invite Principal" : "Invite Witness"}
				/>
			) : null}

			{appointmentId && correctInviteEmail ? (
				<CorrectGuestInviteEmailDialog
					open
					onOpenChange={open => {
						if (!open) setCorrectInviteEmail(null)
					}}
					appointmentId={appointmentId}
					currentEmail={correctInviteEmail}
					roleLabel={
						participants.find(p => p.email === correctInviteEmail)?.intendedSignerRole ===
						"principal"
							? "Client"
							: "Witness"
					}
				/>
			) : null}
		</>
	)
})
