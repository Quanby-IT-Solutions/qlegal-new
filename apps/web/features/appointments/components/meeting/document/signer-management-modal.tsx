"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	ArrowLeft01Icon,
	ArrowRight01Icon,
	ArrowUp01Icon,
	Mail01Icon,
	UserIcon,
	UserMultiple02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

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
import { cn } from "@/core/lib/utils"
import {
	InviteGuestDialog,
	type GuestInviteRole,
} from "@/features/appointments/components/meeting/invite-guest-dialog"

import {
	defaultPresenceForHybridRole,
	getFullName,
	type SignerParticipant,
	type SignerPresenceMode,
	type SignerRole,
} from "./meeting-signer-types"

type WizardStep = "invite" | "select" | "roles" | "order"

/** Non-ENP signers first (selection order), then notary last. Always includes ENP when known. */
function buildSigningOrder(selectedIds: string[], enpUserId?: string): string[] {
	if (!enpUserId) return [...selectedIds]
	const nonEnp = selectedIds.filter(id => id !== enpUserId)
	return [...nonEnp, enpUserId]
}

function defaultRoleForParticipant(
	p: SignerParticipant | undefined,
	existing?: SignerRole
): SignerRole {
	if (existing) return existing
	if (p?.intendedSignerRole === "witness" || p?.intendedSignerRole === "principal") {
		return p.intendedSignerRole
	}
	return "principal"
}

export type SignerManagementModalProps = {
	appointmentId: string
	participants: SignerParticipant[]
	signerUserIds: string[]
	signerRoles: Record<string, SignerRole>
	/** Existing hybrid venue choices keyed by userId (from MSR assignments). */
	signerPresenceModes?: Record<string, SignerPresenceMode>
	isOpen: boolean
	onOpenChange: (open: boolean) => void
	isEnp: boolean
	/** Hybrid mixed-presence: ENP chooses office (IEN) vs video (REN) per signer. */
	isHybridSession?: boolean
	onSignersChange: (
		userIds: string[],
		roles: Record<string, SignerRole>,
		presenceModes?: Record<string, SignerPresenceMode>
	) => void | Promise<void>
}

export const SignerManagementModal = React.memo(function SignerManagementModal({
	appointmentId,
	participants,
	signerUserIds,
	signerRoles,
	signerPresenceModes = {},
	isOpen,
	onOpenChange,
	isEnp,
	isHybridSession = false,
	onSignersChange,
}: SignerManagementModalProps) {
	const [step, setStep] = React.useState<WizardStep>("invite")
	const [selectedUserIds, setSelectedUserIds] = React.useState<string[]>([])
	const [roles, setRoles] = React.useState<Record<string, SignerRole>>({})
	const [presenceModes, setPresenceModes] = React.useState<Record<string, SignerPresenceMode>>({})
	const [orderedUserIds, setOrderedUserIds] = React.useState<string[]>([])
	const [saving, setSaving] = React.useState(false)
	const [inviteDialogOpen, setInviteDialogOpen] = React.useState(false)
	const [inviteDefaultRole, setInviteDefaultRole] = React.useState<GuestInviteRole>("witness")
	const [inviteLockRole, setInviteLockRole] = React.useState(false)

	const enpUserId = React.useMemo(
		() => participants.find(p => p.role === "enp")?.userId,
		[participants]
	)

	React.useEffect(() => {
		if (!isOpen) return
		setStep("invite")
		setInviteDialogOpen(false)
		const initialSelected = [...signerUserIds]
		if (enpUserId && !initialSelected.includes(enpUserId)) {
			initialSelected.push(enpUserId)
		}
		setSelectedUserIds(initialSelected)
		const seededRoles: Record<string, SignerRole> = { ...signerRoles }
		for (const p of participants) {
			if (p.userId === enpUserId) continue
			if (!seededRoles[p.userId] && p.intendedSignerRole) {
				seededRoles[p.userId] = p.intendedSignerRole
			}
		}
		setRoles(seededRoles)
		const seededPresence: Record<string, SignerPresenceMode> = { ...signerPresenceModes }
		for (const id of initialSelected) {
			if (seededPresence[id] === "in_person" || seededPresence[id] === "remote") continue
			const p = participants.find(x => x.userId === id)
			if (p?.presenceMode === "in_person" || p?.presenceMode === "remote") {
				seededPresence[id] = p.presenceMode
				continue
			}
			const role =
				id === enpUserId ? ("notary" as const) : defaultRoleForParticipant(p, seededRoles[id])
			seededPresence[id] = isHybridSession
				? defaultPresenceForHybridRole(role === "witness" ? "witness" : role === "notary" ? "notary" : "principal")
				: "remote"
		}
		setPresenceModes(seededPresence)
		setOrderedUserIds(buildSigningOrder(initialSelected, enpUserId))
	}, [
		isOpen,
		signerUserIds,
		signerRoles,
		signerPresenceModes,
		enpUserId,
		participants,
		isHybridSession,
	])

	const selectedNonEnp = React.useMemo(
		() => selectedUserIds.filter(id => id !== enpUserId),
		[selectedUserIds, enpUserId]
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
			setSelectedUserIds(prev => {
				if (checked) return prev.includes(userId) ? prev : [...prev, userId]
				return prev.filter(id => id !== userId)
			})
		},
		[enpUserId]
	)

	const goNextFromSelect = React.useCallback(() => {
		const withEnp =
			enpUserId && !selectedUserIds.includes(enpUserId)
				? [...selectedUserIds, enpUserId]
				: selectedUserIds
		const nonEnp = withEnp.filter(id => id !== enpUserId)
		if (withEnp.length === 0) {
			toast.error("Select at least one signer.")
			return
		}
		if (nonEnp.length === 0) {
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
		setOrderedUserIds(buildSigningOrder(withEnp, enpUserId))
		setStep("roles")
	}, [selectedUserIds, roles, enpUserId, participants])

	const goNextFromRoles = React.useCallback(() => {
		setStep("order")
	}, [])

	const moveOrder = React.useCallback(
		(index: number, direction: -1 | 1) => {
			setOrderedUserIds(prev => {
				if (enpUserId && prev[index] === enpUserId) return prev
				const next = [...prev]
				const target = index + direction
				if (target < 0 || target >= next.length) return prev
				// Never move anyone into/out of the notary's last slot.
				if (enpUserId && (next[target] === enpUserId || index === next.length - 1)) {
					return prev
				}
				const tmp = next[index]!
				next[index] = next[target]!
				next[target] = tmp
				return buildSigningOrder(next, enpUserId)
			})
		},
		[enpUserId]
	)

	const handleSave = React.useCallback(async () => {
		const ordered = buildSigningOrder(orderedUserIds, enpUserId)
		if (!ordered.length) {
			toast.error("Signing order is empty.")
			return
		}
		if (enpUserId && ordered[ordered.length - 1] !== enpUserId) {
			toast.error("The notary must sign last.")
			return
		}
		const finalRoles: Record<string, SignerRole> = {}
		const finalPresence: Record<string, SignerPresenceMode> = {}
		for (const userId of ordered) {
			if (userId === enpUserId) {
				finalRoles[userId] = "principal"
			} else {
				const p = participants.find(x => x.userId === userId)
				finalRoles[userId] = defaultRoleForParticipant(p, roles[userId])
			}
			if (isHybridSession) {
				const roleForDefault =
					userId === enpUserId
						? ("notary" as const)
						: finalRoles[userId] === "witness"
							? ("witness" as const)
							: ("principal" as const)
				finalPresence[userId] =
					presenceModes[userId] === "in_person" || presenceModes[userId] === "remote"
						? presenceModes[userId]!
						: defaultPresenceForHybridRole(roleForDefault)
			}
		}
		setSaving(true)
		try {
			await onSignersChange(ordered, finalRoles, isHybridSession ? finalPresence : undefined)
			onOpenChange(false)
			toast.success("Signers assigned")
		} catch {
			toast.error("Could not save signers.")
		} finally {
			setSaving(false)
		}
	}, [
		orderedUserIds,
		roles,
		presenceModes,
		enpUserId,
		isHybridSession,
		onSignersChange,
		onOpenChange,
		participants,
	])

	const orderRows = React.useMemo(() => {
		return orderedUserIds
			.map(id => participants.find(p => p.userId === id))
			.filter((p): p is SignerParticipant => Boolean(p))
	}, [orderedUserIds, participants])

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
			? "Invite anyone who must sign as Witness or Principal before you select them on this document."
			: step === "select"
				? "Choose who must sign this instrument."
				: step === "roles"
					? "Roles are prefilled from invites when available. Confirm Principal or Witness for each signer (ENP signs as notary)."
					: "Order determines signing sequence. The notary always signs last."

	return (
		<>
			<Dialog
				open={isOpen}
				onOpenChange={open => {
					if (!open) setInviteDialogOpen(false)
					onOpenChange(open)
				}}
			>
				<DialogContent className="max-w-lg gap-5 p-6 sm:max-w-xl">
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2.5 text-base">
							<HugeiconsIcon icon={UserMultiple02Icon} className="size-5" strokeWidth={2} />
							{stepTitle}
						</DialogTitle>
						<DialogDescription className="text-sm">{stepDescription}</DialogDescription>
					</DialogHeader>

					{step === "invite" ? (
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
										Opens the invite form with role set to Witness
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
										Opens the invite form with role set to Principal
									</span>
								</Button>
							</div>
							<p className="text-muted-foreground text-xs leading-relaxed">
								Already invited everyone you need? Continue to select who signs this document.
								People only appear in the next step after they are invited (and have an account or
								have joined).
							</p>
						</div>
					) : null}

					{step === "select" ? (
						<div className="space-y-3">
							<Alert className="border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-50">
								<AlertTitle className="text-sm">Need someone who is missing?</AlertTitle>
								<AlertDescription className="text-xs leading-relaxed text-amber-950/90 dark:text-amber-50/90">
									Go back to invite them as Witness or Principal. Only people already invited or in
									the meeting appear here.
								</AlertDescription>
							</Alert>
							<div className="border-border max-h-[28rem] space-y-1 overflow-y-auto rounded-lg border p-2">
								{participants.map(p => {
									const isEnpParticipant = Boolean(enpUserId && p.userId === enpUserId)
									const checked = isEnpParticipant || selectedUserIds.includes(p.userId)
									const inviteRole = p.intendedSignerRole
									return (
										<label
											key={p.userId}
											className={cn(
												"hover:bg-muted/50 flex cursor-pointer items-center gap-3 rounded-md px-3 py-3",
												checked && "bg-muted/60",
												isEnpParticipant && "cursor-default"
											)}
										>
											<Checkbox
												checked={checked}
												disabled={isEnpParticipant}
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
											</div>
											{isEnpParticipant ? (
												<span className="text-muted-foreground text-xs">ENP · signs last</span>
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
							{isHybridSession ? (
								<p className="text-muted-foreground text-xs">
									For hybrid acts, choose each signer&apos;s venue: office (IEN) or video (REN).
								</p>
							) : null}
							{selectedNonEnp.map(userId => {
								const p = participants.find(x => x.userId === userId)
								if (!p) return null
								const roleValue = roles[userId] ?? defaultRoleForParticipant(p)
								return (
									<div
										key={userId}
										className="bg-muted/30 flex flex-col gap-2 rounded-md border px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
									>
										<div className="min-w-0">
											<p className="truncate text-sm font-medium">{getFullName(p)}</p>
											<p className="text-muted-foreground truncate text-xs">{p.email}</p>
										</div>
										<div className="flex flex-wrap items-center gap-2">
											<Select
												value={roleValue}
												onValueChange={v => {
													const nextRole = v as SignerRole
													setRoles(prev => ({ ...prev, [userId]: nextRole }))
													if (isHybridSession) {
														setPresenceModes(prev => ({
															...prev,
															[userId]:
																prev[userId] ?? defaultPresenceForHybridRole(nextRole),
														}))
													}
												}}
											>
												<SelectTrigger className="h-9 w-[8.5rem] text-sm capitalize">
													<SelectValue />
												</SelectTrigger>
												<SelectContent>
													<SelectItem value="principal">Principal</SelectItem>
													<SelectItem value="witness">Witness</SelectItem>
												</SelectContent>
											</Select>
											{isHybridSession ? (
												<Select
													value={
														presenceModes[userId] ??
														defaultPresenceForHybridRole(roleValue)
													}
													onValueChange={v =>
														setPresenceModes(prev => ({
															...prev,
															[userId]: v === "in_person" ? "in_person" : "remote",
														}))
													}
												>
													<SelectTrigger className="h-9 w-[10.5rem] text-sm">
														<SelectValue />
													</SelectTrigger>
													<SelectContent>
														<SelectItem value="in_person">Office (IEN)</SelectItem>
														<SelectItem value="remote">Video (REN)</SelectItem>
													</SelectContent>
												</Select>
											) : null}
										</div>
									</div>
								)
							})}
							{isHybridSession && enpUserId ? (
								(() => {
									const enp = participants.find(x => x.userId === enpUserId)
									if (!enp) return null
									return (
										<div className="bg-muted/30 flex flex-col gap-2 rounded-md border px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
											<div className="min-w-0">
												<p className="truncate text-sm font-medium">{getFullName(enp)}</p>
												<p className="text-muted-foreground text-xs">Notary</p>
											</div>
											<Select
												value={presenceModes[enpUserId] ?? "in_person"}
												onValueChange={v =>
													setPresenceModes(prev => ({
														...prev,
														[enpUserId]: v === "in_person" ? "in_person" : "remote",
													}))
												}
											>
												<SelectTrigger className="h-9 w-[10.5rem] text-sm">
													<SelectValue />
												</SelectTrigger>
												<SelectContent>
													<SelectItem value="in_person">Office (IEN)</SelectItem>
													<SelectItem value="remote">Video (REN)</SelectItem>
												</SelectContent>
											</Select>
										</div>
									)
								})()
							) : null}
						</div>
					) : null}

					{step === "order" ? (
						<div className="border-border max-h-[28rem] space-y-2 overflow-y-auto rounded-lg border p-3">
							{orderRows.map((p, index) => {
								const isNotary = Boolean(enpUserId && p.userId === enpUserId)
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
											</p>
										</div>
										{isEnp && !isNotary ? (
											<div className="flex shrink-0 flex-col">
												<Button
													type="button"
													variant="ghost"
													size="icon"
													className="size-8"
													disabled={index === 0}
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
										) : isNotary ? (
											<span className="text-muted-foreground shrink-0 text-[10px] font-medium tracking-wide uppercase">
												Fixed
											</span>
										) : null}
									</div>
								)
							})}
						</div>
					) : null}

					<DialogFooter className="gap-3 sm:justify-between">
						{step === "invite" ? (
							<>
								<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
									Cancel
								</Button>
								<Button type="button" onClick={() => setStep("select")}>
									Continue to Select Signers
									<HugeiconsIcon icon={ArrowRight01Icon} className="ml-1 size-4" strokeWidth={2} />
								</Button>
							</>
						) : null}
						{step === "select" ? (
							<>
								<Button type="button" variant="outline" onClick={() => setStep("invite")}>
									<HugeiconsIcon icon={ArrowLeft01Icon} className="mr-1 size-4" strokeWidth={2} />
									Back
								</Button>
								<Button type="button" onClick={goNextFromSelect}>
									Next
									<HugeiconsIcon icon={ArrowRight01Icon} className="ml-1 size-4" strokeWidth={2} />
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
									<HugeiconsIcon icon={ArrowRight01Icon} className="ml-1 size-4" strokeWidth={2} />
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
				</DialogContent>
			</Dialog>

			<InviteGuestDialog
				appointmentId={appointmentId}
				open={inviteDialogOpen}
				onOpenChange={setInviteDialogOpen}
				defaultRole={inviteDefaultRole}
				lockRole={inviteLockRole}
				title={inviteDefaultRole === "principal" ? "Invite Principal" : "Invite Witness"}
				sessionMode={isHybridSession ? "hybrid" : undefined}
			/>
		</>
	)
})
