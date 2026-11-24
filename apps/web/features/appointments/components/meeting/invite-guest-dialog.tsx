"use client"

import * as React from "react"
import { Copy01Icon, Mail01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { useInviteSessionGuestMutation } from "@/features/appointments/api/session-guest.hooks"

export type GuestInviteRole = "principal" | "witness"
export type GuestAppearanceMode = "in_person" | "remote"

export function InviteGuestForm({
	appointmentId,
	defaultRole = "witness",
	lockRole = false,
	compact = false,
	sessionMode,
	onInvited,
}: {
	appointmentId: string
	defaultRole?: GuestInviteRole
	/** When true, role is fixed (e.g. opened via "Invite Witness"). */
	lockRole?: boolean
	compact?: boolean
	sessionMode?: "remote" | "in_person" | "hybrid"
	onInvited?: (role: GuestInviteRole) => void
}) {
	const inviteMut = useInviteSessionGuestMutation()
	const [recipientEmail, setRecipientEmail] = React.useState("")
	const [lastJoinUrl, setLastJoinUrl] = React.useState<string | null>(null)
	const [lastInviteKind, setLastInviteKind] = React.useState<"meeting" | "signing">("meeting")
	const [intendedRole, setIntendedRole] = React.useState<GuestInviteRole>(defaultRole)
	const [appearanceMode, setAppearanceMode] = React.useState<GuestAppearanceMode>("remote")
	const isHybrid = sessionMode === "hybrid"

	React.useEffect(() => {
		setIntendedRole(defaultRole)
	}, [defaultRole])

	async function runInvite(sendEmail: boolean) {
		const email = recipientEmail.trim()
		if (!email) {
			toast.error("Enter the invitee's email.")
			return
		}
		try {
			const result = (await inviteMut.mutateAsync({
				appointmentId,
				recipientEmail: email,
				intendedRole,
				...(isHybrid ? { appearanceMode } : {}),
				sendEmail,
			})) as { joinMeetingUrl: string; inviteKind?: "meeting" | "signing" }
			setLastJoinUrl(result.joinMeetingUrl)
			setLastInviteKind(
				result.inviteKind ?? (appearanceMode === "in_person" ? "signing" : "meeting")
			)
			onInvited?.(intendedRole)
			if (sendEmail) {
				toast.success(
					`Invite email sent to ${email} as ${intendedRole === "principal" ? "Principal" : "Witness"}`
				)
			} else {
				await navigator.clipboard.writeText(result.joinMeetingUrl)
				toast.success(
					result.inviteKind === "signing"
						? "Signing link copied to clipboard"
						: "Invite link copied to clipboard"
				)
			}
		} catch (e) {
			toast.error(
				getOrpcMutationErrorMessage(
					e,
					sendEmail ? "Could not send invite email." : "Could not create invite link."
				)
			)
		}
	}

	async function copyLastLink() {
		if (!lastJoinUrl) return
		try {
			await navigator.clipboard.writeText(lastJoinUrl)
			toast.success("Link copied")
		} catch {
			toast.error("Could not copy link")
		}
	}

	const busy = inviteMut.isPending

	return (
		<div className={cn("space-y-4", compact && "space-y-3")}>
			{!compact ? (
				<p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:text-amber-50">
					Invite witnesses and principals first. Their role is saved with the invite so you do not
					need to reassign it later in Assign Roles. Invited people appear in Select Signers right
					away. If they do not have an account yet, they show as waiting until they join.
				</p>
			) : null}

			<div className="space-y-2">
				<Label htmlFor="invite-guest-email">Email</Label>
				<Input
					id="invite-guest-email"
					type="email"
					value={recipientEmail}
					onChange={e => setRecipientEmail(e.target.value)}
					placeholder="guest@example.com"
					autoComplete="email"
					disabled={busy}
				/>
			</div>

			<div className="space-y-2">
				<Label htmlFor="invite-guest-role">Role</Label>
				{lockRole ? (
					<div className="border-input bg-muted/40 flex h-10 items-center rounded-md border px-3 text-sm font-medium capitalize">
						{intendedRole}
					</div>
				) : (
					<select
						id="invite-guest-role"
						className="border-input bg-background ring-offset-background h-10 w-full rounded-md border px-3 py-2 text-sm"
						value={intendedRole}
						onChange={e =>
							setIntendedRole(e.target.value === "principal" ? "principal" : "witness")
						}
						disabled={busy}
					>
						<option value="witness">Witness</option>
						<option value="principal">Principal</option>
					</select>
				)}
			</div>

			{isHybrid ? (
				<div className="space-y-2">
					<Label htmlFor="invite-guest-appearance">Appearance</Label>
					<select
						id="invite-guest-appearance"
						className="border-input bg-background ring-offset-background h-10 w-full rounded-md border px-3 py-2 text-sm"
						value={appearanceMode}
						onChange={e =>
							setAppearanceMode(e.target.value === "in_person" ? "in_person" : "remote")
						}
						disabled={busy}
					>
						<option value="remote">REN — remote video (meeting link)</option>
						<option value="in_person">IEN — in person (signing link)</option>
					</select>
					<p className="text-muted-foreground text-xs leading-relaxed">
						IEN: document signing link only (no video). REN: join the LiveKit meeting.
					</p>
				</div>
			) : null}

			{lastJoinUrl ? (
				<div className="space-y-2">
					<Label>
						{lastInviteKind === "signing" ? "Latest signing link" : "Latest invite link"}
					</Label>
					<div className="flex gap-2">
						<Input readOnly value={lastJoinUrl} className="text-xs" />
						<Button type="button" size="icon" variant="outline" onClick={() => void copyLastLink()}>
							<HugeiconsIcon icon={Copy01Icon} className="size-4" />
							<span className="sr-only">Copy link</span>
						</Button>
					</div>
				</div>
			) : null}

			<div className={cn("flex flex-col gap-2", compact && "sm:flex-row")}>
				<Button
					type="button"
					className="w-full gap-2"
					disabled={busy}
					onClick={() => void runInvite(true)}
				>
					<HugeiconsIcon icon={Mail01Icon} className="size-4" />
					{busy ? "Sending…" : "Send invite email"}
				</Button>
				<Button
					type="button"
					variant="outline"
					className="w-full gap-2"
					disabled={busy}
					onClick={() => void runInvite(false)}
				>
					<HugeiconsIcon icon={Copy01Icon} className="size-4" />
					{busy
						? "Creating link…"
						: isHybrid && appearanceMode === "in_person"
							? "Copy signing link only"
							: "Copy invite link only"}
				</Button>
			</div>
		</div>
	)
}

export function InviteGuestDialog({
	appointmentId,
	open,
	onOpenChange,
	defaultRole = "witness",
	lockRole = false,
	sessionMode,
	title = "Invite Witness or Principal",
	description,
}: {
	appointmentId: string
	open: boolean
	onOpenChange: (open: boolean) => void
	defaultRole?: GuestInviteRole
	lockRole?: boolean
	sessionMode?: "remote" | "in_person" | "hybrid"
	title?: string
	description?: React.ReactNode
}) {
	const hybridHint =
		sessionMode === "hybrid"
			? " For hybrid, assign IEN (signing link) or REN (meeting link) for this invitee."
			: ""
	const resolvedDescription = description ?? (
		<>
			Invite a <span className="font-medium">Witness</span> or{" "}
			<span className="font-medium">Principal</span> into this live session. Their role is saved
			with the invite and prefilled when you add them as signers on the document.
			{hybridHint}
		</>
	)

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>
						{resolvedDescription}
						{description && hybridHint ? hybridHint : null}
					</DialogDescription>
				</DialogHeader>

				<div className="py-1">
					{open ? (
						<InviteGuestForm
							key={`${defaultRole}-${String(open)}`}
							appointmentId={appointmentId}
							defaultRole={defaultRole}
							lockRole={lockRole}
							sessionMode={sessionMode}
						/>
					) : null}
				</div>

				<DialogFooter>
					<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
						Done
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
