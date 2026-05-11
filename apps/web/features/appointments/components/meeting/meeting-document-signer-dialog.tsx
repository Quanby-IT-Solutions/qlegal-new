"use client"

import * as React from "react"

import type { UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { toast } from "sonner"

import {
	useAddMeetingDocumentSignerMutation,
	useCreateMeetingDocumentProjectMutation,
	useMeetingSignerParticipantsQuery,
} from "../../api/meeting.hooks"

type WizardStep = 1 | 2 | 3
type SignerRole = "principal" | "witness"

interface SelectedSigner {
	userId: string
	displayName: string
	email: string
	roleKind: "enp" | "client" | "guest_signer"
	role: SignerRole
}

const STEP_META: Record<
	WizardStep,
	{
		title: string
		help: string
	}
> = {
	1: {
		title: "Select Signers",
		help: "Choose participants who should be included in this document.",
	},
	2: {
		title: "Assign Roles",
		help: "Assign each non-notary signer as Principal or Witness.",
	},
	3: {
		title: "Set Signing Order",
		help: "Arrange signing sequence. The first signer signs first.",
	},
}

export function MeetingDocumentSignerDialog({
	meetingId,
	documentId,
	docoReady,
	projectHint,
	onSavedSigners,
}: {
	meetingId: string
	documentId: string
	/** Backend requires doconchainProjectUuid — true after DC project creation for this file */
	docoReady: boolean
	projectHint?: string | null
	onSavedSigners?: (signers: Array<{ email: string; role: SignerRole }>) => void
}) {
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const participantsQ = useMeetingSignerParticipantsQuery(meetingId)
	const addSigner = useAddMeetingDocumentSignerMutation()
	const createProject = useCreateMeetingDocumentProjectMutation()

	const [open, setOpen] = React.useState(false)
	const [step, setStep] = React.useState<WizardStep>(1)
	const [selected, setSelected] = React.useState<SelectedSigner[]>([])
	const [error, setError] = React.useState<string | null>(null)

	const role = profile?.role
	const isEnp = role === "enp"
	const canOpen = isEnp && documentId.length > 0
	const busy = addSigner.isPending || createProject.isPending
	const participants = participantsQ.data ?? []
	const selectedCount = selected.length
	const selectedNonEnp = selected.filter(s => s.roleKind !== "enp")
	const selectedEnp = selected.find(s => s.roleKind === "enp")

	const disabledReason = !isEnp
		? "Only the meeting ENP can add signers."
		: documentId.length === 0
			? "No instrument on this card yet."
			: undefined

	React.useEffect(() => {
		if (!open) return
		if (participants.length === 0) return
		setSelected(prev => {
			const mapped = new Map(prev.map(item => [item.userId, item]))
			return participants
				.filter(item => mapped.has(item.userId))
				.map(item => mapped.get(item.userId)!)
		})
	}, [open, participants])

	function toggleParticipant(userId: string) {
		const item = participants.find(p => p.userId === userId)
		if (!item) return
		setSelected(prev => {
			const exists = prev.some(s => s.userId === userId)
			if (exists) return prev.filter(s => s.userId !== userId)
			return [
				...prev,
				{
					userId: item.userId,
					displayName: item.displayName,
					email: item.email,
					roleKind: item.role,
					role: "principal",
				},
			]
		})
	}

	function updateRole(userId: string, nextRole: SignerRole) {
		setSelected(prev => prev.map(item => (item.userId === userId ? { ...item, role: nextRole } : item)))
	}

	function moveSigner(userId: string, direction: "up" | "down") {
		setSelected(prev => {
			const idx = prev.findIndex(item => item.userId === userId)
			if (idx < 0) return prev
			if (direction === "up" && idx === 0) return prev
			if (direction === "down" && idx === prev.length - 1) return prev
			const copy = [...prev]
			const swapIdx = direction === "up" ? idx - 1 : idx + 1
			;[copy[idx], copy[swapIdx]] = [copy[swapIdx]!, copy[idx]!]
			return copy
		})
	}

	function resetWizard() {
		setStep(1)
		setError(null)
		setSelected([])
	}

	function onClose(nextOpen: boolean) {
		setOpen(nextOpen)
		if (!nextOpen) resetWizard()
	}

	function validateStep1(): boolean {
		if (selectedCount === 0) {
			setError("Select at least one signer to continue.")
			return false
		}
		if (selectedNonEnp.length === 0) {
			setError("Select at least one non-ENP signer.")
			return false
		}
		return true
	}

	function nextStep() {
		setError(null)
		if (step === 1) {
			if (!validateStep1()) return
			setStep(2)
			return
		}
		if (step === 2) {
			setStep(3)
		}
	}

	function prevStep() {
		setError(null)
		setStep(prev => (prev > 1 ? ((prev - 1) as WizardStep) : prev))
	}

	async function onSave() {
		if (!canOpen) return
		setError(null)
		if (!validateStep1()) return
		try {
			if (!docoReady) {
				await createProject.mutateAsync({ meetingId, documentId })
			}
			let sequence = 1
			for (const signer of selected) {
				const parts = signer.displayName.trim().split(/\s+/).filter(Boolean)
				const firstName =
					parts[0] ?? (signer.roleKind === "enp" ? "Notary" : "Signer")
				const lastName = parts.slice(1).join(" ") || "."
				await addSigner.mutateAsync({
					meetingId,
					documentId,
					email: signer.email,
					firstName,
					lastName,
					sequence,
				})
				sequence += 1
			}
			onSavedSigners?.(
				selected
					.filter(signer => signer.roleKind !== "enp")
					.map(signer => ({ email: signer.email.toLowerCase(), role: signer.role }))
			)
			toast.success(
				docoReady
					? "Signers added to Doconchain project."
					: "Project prepared and signers added."
			)
			onClose(false)
		} catch (err) {
			const msg = getOrpcMutationErrorMessage(err, "Could not add signer.")
			setError(msg)
			toast.error(msg)
		}
	}

	return (
		<Dialog open={open} onOpenChange={onClose}>
			<DialogTrigger
				render={<Button size="sm" variant="outline" className="w-full" />}
				disabled={!canOpen}
				title={disabledReason ?? "Register a signer (must already have a platform account)"}
			>
				Add signer
			</DialogTrigger>
			<DialogContent className="sm:max-w-md">
				<div className="space-y-4">
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2 text-lg">
							<span className="bg-muted inline-flex size-6 items-center justify-center rounded-full text-xs">
								👥
							</span>
							{STEP_META[step].title}
						</DialogTitle>
						<p className="text-muted-foreground text-sm">{STEP_META[step].help}</p>
						{projectHint ? (
							<p className="text-muted-foreground text-sm">
								Doconchain project: <span className="font-mono text-xs">{projectHint}</span>
							</p>
						) : null}
					</DialogHeader>

					<div className="bg-muted/30 max-h-[320px] space-y-2 overflow-y-auto rounded-lg border p-3">
						{step === 1 ? (
							<>
								<p className="text-muted-foreground text-xs">
									Selected: <span className="font-semibold">{selectedCount}</span> of{" "}
									<span className="font-semibold">{participants.length}</span>
								</p>
								{participants.map(item => {
									const checked = selected.some(s => s.userId === item.userId)
									return (
										<button
											key={item.userId}
											type="button"
											onClick={() => toggleParticipant(item.userId)}
											className={cn(
												"w-full rounded-md border p-3 text-left",
												checked ? "bg-muted/50 border-primary/50" : "bg-background"
											)}
										>
											<div className="flex items-start gap-3">
												<input
													type="checkbox"
													className="mt-0.5"
													checked={checked}
													readOnly
													aria-label={`Select ${item.displayName}`}
												/>
												<div className="min-w-0">
													<p className="truncate text-sm font-medium">{item.displayName}</p>
													<p className="text-muted-foreground truncate text-xs">{item.email}</p>
												</div>
											</div>
										</button>
									)
								})}
							</>
						) : null}

						{step === 2 ? (
							<>
								{selectedNonEnp.map(item => (
									<div key={item.userId} className="bg-background space-y-2 rounded-md border p-3">
										<div>
											<p className="truncate text-sm font-medium">{item.displayName}</p>
											<p className="text-muted-foreground truncate text-xs">{item.email}</p>
										</div>
										<div className="space-y-1">
											<Label className="text-xs">Role</Label>
											<select
												className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
												value={item.role}
												onChange={e => updateRole(item.userId, e.target.value as SignerRole)}
												disabled={busy}
											>
												<option value="principal">Principal</option>
												<option value="witness">Witness</option>
											</select>
										</div>
									</div>
								))}
							</>
						) : null}

						{step === 3 ? (
							<div className="space-y-2">
								{selected.map((item, index) => {
									const roleLabel = item.roleKind === "enp" ? "notary" : item.role
									return (
										<div key={item.userId} className="bg-background flex items-center gap-3 rounded-md border p-3">
											<span className="bg-muted inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
												{index + 1}
											</span>
											<div className="min-w-0 flex-1">
												<p className="truncate text-sm font-medium">
													{item.displayName}{" "}
													<span className="text-muted-foreground text-xs">({roleLabel})</span>
												</p>
												<p className="text-muted-foreground truncate text-xs">{item.email}</p>
											</div>
											<div className="flex flex-col gap-1">
												<Button
													type="button"
													variant="ghost"
													size="sm"
													className="h-7 px-2"
													onClick={() => moveSigner(item.userId, "up")}
													disabled={index === 0 || busy}
												>
													↑
												</Button>
												<Button
													type="button"
													variant="ghost"
													size="sm"
													className="h-7 px-2"
													onClick={() => moveSigner(item.userId, "down")}
													disabled={index === selected.length - 1 || busy}
												>
													↓
												</Button>
											</div>
										</div>
									)
								})}
								<p className="text-muted-foreground text-xs">The first signer signs first.</p>
								{selectedEnp ? (
									<p className="text-muted-foreground text-xs">
										{selectedEnp.displayName} is shown as notary in signing order.
									</p>
								) : null}
							</div>
						) : null}

						{participantsQ.isLoading ? (
							<p className="text-muted-foreground text-xs">Loading meeting participants…</p>
						) : null}
						{!participantsQ.isLoading && participants.length === 0 ? (
							<p className="text-muted-foreground text-xs">No participants available for this meeting.</p>
						) : null}
					</div>

					{error && <p className="text-destructive text-xs">{error}</p>}

					<DialogFooter
						className={cn(
							"grid gap-2",
							step === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"
						)}
					>
						{step === 1 ? (
							<>
								<Button type="button" variant="outline" onClick={() => onClose(false)} disabled={busy}>
									Cancel
								</Button>
								<Button type="button" onClick={nextStep} disabled={busy || participants.length === 0}>
									Next
								</Button>
							</>
						) : null}

						{step === 2 ? (
							<>
								<Button type="button" variant="outline" onClick={prevStep} disabled={busy}>
									Back
								</Button>
								<Button type="button" onClick={nextStep} disabled={busy || selectedNonEnp.length === 0}>
									Next
								</Button>
							</>
						) : null}

						{step === 3 ? (
							<>
								<Button type="button" variant="outline" onClick={prevStep} disabled={busy}>
									Back
								</Button>
								<Button type="button" variant="outline" onClick={() => onClose(false)} disabled={busy}>
									Cancel
								</Button>
								<Button type="button" onClick={onSave} disabled={busy || selectedNonEnp.length === 0}>
									{busy ? "Saving…" : "Save"}
								</Button>
							</>
						) : null}
					</DialogFooter>
				</div>
			</DialogContent>
		</Dialog>
	)
}
