"use client"

import * as React from "react"
import { Mail01Icon, QrCodeIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { EnterpriseClient } from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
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
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { MeetingPaymentQrCanvas } from "@/features/appointments/components/meeting/meeting-payment-qr"
import {
	useEnterpriseClientJoinLinkMutation,
	useEnterpriseClientsQuery,
	useInviteEnterpriseClientMutation,
	useRemoveEnterpriseClientMutation,
	useResendEnterpriseClientInviteMutation,
	useRevokeEnterpriseClientInviteMutation,
} from "@/features/enterprises/api/enterprises.hooks"
import {
	clientDateLabel,
	clientsSummary,
	clientStatusLabel,
} from "@/features/enterprises/lib/enterprise-copy"

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function statusVariant(
	status: EnterpriseClient["status"]
): "secondary" | "outline" | "destructive" {
	if (status === "joined") return "secondary"
	if (status === "revoked") return "destructive"
	return "outline"
}

/**
 * T-014 shared clients panel: superadmin opens it from an enterprise row, an enterprise admin
 * sees it on `/admin/clients`. The server scopes every call to the caller's tree.
 */
export function EnterpriseClientsPanel({
	enterpriseId,
	enterpriseName,
	bare = false,
}: {
	enterpriseId: string
	enterpriseName: string
	/** Inside a dialog: no outer card. */
	bare?: boolean
}) {
	const clientsQ = useEnterpriseClientsQuery(enterpriseId)
	const resend = useResendEnterpriseClientInviteMutation()
	const revoke = useRevokeEnterpriseClientInviteMutation()
	const remove = useRemoveEnterpriseClientMutation()
	const [search, setSearch] = React.useState("")
	const [inviteOpen, setInviteOpen] = React.useState(false)
	const [linkOpen, setLinkOpen] = React.useState(false)
	const [revokeTarget, setRevokeTarget] = React.useState<EnterpriseClient | null>(null)
	const [removeTarget, setRemoveTarget] = React.useState<EnterpriseClient | null>(null)

	const rows = clientsQ.data ?? []
	const query = search.trim().toLowerCase()
	const visible = query
		? rows.filter(row => `${row.name ?? ""} ${row.email}`.toLowerCase().includes(query))
		: rows

	const header = (
		<div className="flex flex-wrap items-start justify-between gap-3">
			<div className="space-y-1">
				<CardTitle>Clients — {enterpriseName}</CardTitle>
				<p className="text-muted-foreground text-sm">
					{clientsQ.isSuccess ? clientsSummary(rows) : "Loading clients…"}
				</p>
			</div>
			<div className="flex flex-wrap gap-2">
				<Button variant="outline" size="sm" onClick={() => setLinkOpen(true)}>
					<HugeiconsIcon icon={QrCodeIcon} strokeWidth={2} data-icon="inline-start" />
					Join link / QR
				</Button>
				<Button size="sm" onClick={() => setInviteOpen(true)}>
					<HugeiconsIcon icon={Mail01Icon} strokeWidth={2} data-icon="inline-start" />
					Invite client
				</Button>
			</div>
		</div>
	)

	const body = (
		<div className="space-y-4">
			{clientsQ.isError ? (
				<div className="bg-destructive/10 dark:bg-destructive/20 flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-sm text-red-700 dark:text-red-300">
					<span>
						{clientsQ.error instanceof Error ? clientsQ.error.message : "Failed to load clients"}
					</span>
					<Button variant="outline" size="sm" onClick={() => clientsQ.refetch()}>
						Retry
					</Button>
				</div>
			) : null}
			<Input
				placeholder="Search by name or email…"
				value={search}
				onChange={event => setSearch(event.target.value)}
				className="max-w-sm"
				aria-label="Search clients"
			/>
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead>Name</TableHead>
						<TableHead>Email</TableHead>
						<TableHead>Status</TableHead>
						<TableHead>Invited by</TableHead>
						<TableHead>Date</TableHead>
						<TableHead className="text-right">Actions</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{clientsQ.isPending ? (
						<TableRow>
							<TableCell colSpan={6} className="text-muted-foreground text-center">
								Loading clients…
							</TableCell>
						</TableRow>
					) : null}
					{visible.map(row => (
						<TableRow key={row.id}>
							<TableCell className="font-medium">{row.name ?? "—"}</TableCell>
							<TableCell className="text-sm">{row.email}</TableCell>
							<TableCell>
								<Badge variant={statusVariant(row.status)}>{clientStatusLabel(row.status)}</Badge>
							</TableCell>
							<TableCell className="text-sm">{row.invitedByName ?? "—"}</TableCell>
							<TableCell className="text-muted-foreground text-sm">
								{clientDateLabel(row)}
							</TableCell>
							<TableCell className="text-right">
								<div className="flex justify-end gap-2">
									{row.status === "joined" && row.userId ? (
										<Button variant="outline" size="sm" onClick={() => setRemoveTarget(row)}>
											Remove
										</Button>
									) : null}
									{row.status === "pending" || row.status === "expired" ? (
										<>
											<Button
												variant="outline"
												size="sm"
												disabled={resend.isPending}
												onClick={() =>
													void resend
														.mutateAsync(row.id)
														.then(() => toast.success(`Invite resent to ${row.email}.`))
														.catch(error =>
															toast.error(
																getOrpcMutationErrorMessage(error, "Failed to resend invite")
															)
														)
												}
											>
												Resend
											</Button>
											<Button variant="outline" size="sm" onClick={() => setRevokeTarget(row)}>
												Revoke
											</Button>
										</>
									) : null}
									{row.status === "revoked" ? (
										<span className="text-muted-foreground text-xs">No actions</span>
									) : null}
								</div>
							</TableCell>
						</TableRow>
					))}
					{clientsQ.isSuccess && rows.length === 0 ? (
						<TableRow>
							<TableCell colSpan={6} className="text-muted-foreground text-center">
								No clients have joined yet. Invite a client or share the join link.
							</TableCell>
						</TableRow>
					) : null}
					{clientsQ.isSuccess && rows.length > 0 && visible.length === 0 ? (
						<TableRow>
							<TableCell colSpan={6} className="text-muted-foreground text-center">
								No clients match your search.
							</TableCell>
						</TableRow>
					) : null}
				</TableBody>
			</Table>
			{rows.length > 0 ? (
				<p className="text-muted-foreground text-xs">
					Showing {visible.length} of {rows.length} · dates are Asia/Manila
				</p>
			) : null}
		</div>
	)

	return (
		<>
			{bare ? (
				<div className="space-y-4">
					{header}
					{body}
				</div>
			) : (
				<Card>
					<CardHeader>{header}</CardHeader>
					<CardContent>{body}</CardContent>
				</Card>
			)}

			<InviteClientDialog
				open={inviteOpen}
				onOpenChange={setInviteOpen}
				enterpriseId={enterpriseId}
				enterpriseName={enterpriseName}
			/>
			<ClientJoinLinkDialog
				open={linkOpen}
				onOpenChange={setLinkOpen}
				enterpriseId={enterpriseId}
				enterpriseName={enterpriseName}
			/>

			<AlertDialog
				open={Boolean(revokeTarget)}
				onOpenChange={open => !open && setRevokeTarget(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Revoke invite for {revokeTarget?.email}?</AlertDialogTitle>
						<AlertDialogDescription>
							They will not be able to use this link. You can invite them again later.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={revoke.isPending}
							onClick={() => {
								if (!revokeTarget) return
								void revoke
									.mutateAsync(revokeTarget.id)
									.then(() => {
										toast.success(`Invite revoked for ${revokeTarget.email}.`)
										setRevokeTarget(null)
									})
									.catch(error =>
										toast.error(getOrpcMutationErrorMessage(error, "Failed to revoke invite"))
									)
							}}
						>
							Revoke invite
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<AlertDialog
				open={Boolean(removeTarget)}
				onOpenChange={open => !open && setRemoveTarget(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							Remove {removeTarget?.name ?? removeTarget?.email} from {enterpriseName}?
						</AlertDialogTitle>
						<AlertDialogDescription>
							They will leave this enterprise and return to a personal workspace. In-progress
							bookings can still finish. They will no longer see this enterprise&apos;s notaries for
							new requests.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={remove.isPending}
							onClick={() => {
								if (!removeTarget?.userId) return
								void remove
									.mutateAsync({ id: enterpriseId, userId: removeTarget.userId })
									.then(() => {
										toast.success(`${removeTarget.name ?? removeTarget.email} was removed.`)
										setRemoveTarget(null)
									})
									.catch(error =>
										toast.error(getOrpcMutationErrorMessage(error, "Failed to remove client"))
									)
							}}
						>
							Remove
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}

export function InviteClientDialog({
	open,
	onOpenChange,
	enterpriseId,
	enterpriseName,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	enterpriseId: string
	enterpriseName: string
}) {
	const invite = useInviteEnterpriseClientMutation()
	const [name, setName] = React.useState("")
	const [email, setEmail] = React.useState("")
	const [fieldError, setFieldError] = React.useState<string | null>(null)
	const [serverError, setServerError] = React.useState<string | null>(null)

	function reset() {
		setName("")
		setEmail("")
		setFieldError(null)
		setServerError(null)
	}

	async function submit() {
		const trimmed = email.trim()
		if (!EMAIL_RE.test(trimmed)) {
			setFieldError("Enter a valid email.")
			return
		}
		setFieldError(null)
		setServerError(null)
		try {
			await invite.mutateAsync({ id: enterpriseId, email: trimmed, name: name.trim() || undefined })
			toast.success(`Invite sent to ${trimmed}.`, {
				description: "If they already have an account, the email asks them to sign in to accept.",
			})
			reset()
			onOpenChange(false)
		} catch (error) {
			setServerError(getOrpcMutationErrorMessage(error, "Failed to send invite"))
		}
	}

	return (
		<Dialog
			open={open}
			onOpenChange={next => {
				onOpenChange(next)
				if (!next) reset()
			}}
		>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Invite a client to {enterpriseName}</DialogTitle>
					<DialogDescription>
						We&apos;ll email a one-time link. If they already have an account, they must sign in
						with that email to accept. Nobody is added until they accept.
					</DialogDescription>
				</DialogHeader>
				<form
					className="space-y-4"
					onSubmit={event => {
						event.preventDefault()
						void submit()
					}}
				>
					<div className="space-y-2">
						<Label htmlFor="invite-client-name">Name (optional)</Label>
						<Input
							id="invite-client-name"
							value={name}
							onChange={event => setName(event.target.value)}
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="invite-client-email">Email</Label>
						<Input
							id="invite-client-email"
							type="email"
							value={email}
							aria-invalid={Boolean(fieldError)}
							aria-describedby={fieldError ? "invite-client-email-error" : undefined}
							onChange={event => setEmail(event.target.value)}
						/>
						{fieldError ? (
							<p id="invite-client-email-error" className="text-sm text-red-700 dark:text-red-300">
								{fieldError}
							</p>
						) : null}
					</div>
					{serverError ? (
						<p
							role="alert"
							className="bg-destructive/10 dark:bg-destructive/20 rounded-lg p-3 text-sm text-red-700 dark:text-red-300"
						>
							{serverError}
						</p>
					) : null}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							Cancel
						</Button>
						<Button type="submit" disabled={invite.isPending}>
							{invite.isPending ? "Sending…" : "Send invite"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}

export function ClientJoinLinkDialog({
	open,
	onOpenChange,
	enterpriseId,
	enterpriseName,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	enterpriseId: string
	enterpriseName: string
}) {
	const joinLink = useEnterpriseClientJoinLinkMutation()
	const [url, setUrl] = React.useState<string | null>(null)
	const [confirmRotate, setConfirmRotate] = React.useState(false)
	const { mutateAsync } = joinLink

	React.useEffect(() => {
		if (!open) return
		let cancelled = false
		void mutateAsync({ id: enterpriseId })
			.then(result => {
				if (!cancelled) setUrl(result.inviteUrl)
			})
			.catch(error => {
				if (cancelled) return
				toast.error(getOrpcMutationErrorMessage(error, "Failed to load the join link"))
				onOpenChange(false)
			})
		return () => {
			cancelled = true
		}
	}, [open, enterpriseId, mutateAsync, onOpenChange])

	return (
		<>
			<Dialog
				open={open}
				onOpenChange={next => {
					onOpenChange(next)
					if (!next) setUrl(null)
				}}
			>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Client join link — {enterpriseName}</DialogTitle>
						<DialogDescription>
							Anyone with this link or QR can request to join this enterprise as a client. Existing
							accounts must sign in to confirm. New emails receive a confirmation link first.
						</DialogDescription>
					</DialogHeader>
					{url ? (
						<div className="space-y-4">
							<div className="flex justify-center">
								<MeetingPaymentQrCanvas payload={url} label="Client join QR code" width={220} />
							</div>
							<div className="flex gap-2">
								<Input readOnly value={url} aria-label="Client join link" />
								<Button
									variant="outline"
									onClick={() => {
										void navigator.clipboard
											.writeText(url)
											.then(() => toast.success("Invite link copied"))
									}}
								>
									Copy
								</Button>
							</div>
						</div>
					) : (
						<p className="text-muted-foreground text-sm">Loading join link…</p>
					)}
					<DialogFooter>
						<Button
							variant="outline"
							disabled={!url || joinLink.isPending}
							onClick={() => setConfirmRotate(true)}
						>
							Rotate link
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			<AlertDialog open={confirmRotate} onOpenChange={setConfirmRotate}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Rotate this link?</AlertDialogTitle>
						<AlertDialogDescription>
							Rotating this link stops the current QR and URL from working. People who already
							joined stay members.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={joinLink.isPending}
							onClick={() =>
								void mutateAsync({ id: enterpriseId, rotate: true })
									.then(result => {
										setUrl(result.inviteUrl)
										setConfirmRotate(false)
										toast.success("Join link rotated")
									})
									.catch(error =>
										toast.error(getOrpcMutationErrorMessage(error, "Failed to rotate the link"))
									)
							}
						>
							Rotate link
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}
