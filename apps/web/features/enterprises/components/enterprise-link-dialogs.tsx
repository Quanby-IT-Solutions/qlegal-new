"use client"

import * as React from "react"
import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { Enterprise } from "@repo/contracts"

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
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/core/components/ui/command"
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
import {
	useCancelEnterpriseLinkInviteMutation,
	useCreateEnterpriseLinkInviteMutation,
	useEnterpriseLinkImpactQuery,
	useEnterpriseLinkInvitesQuery,
	useMoveEnterpriseMutation,
	useResendEnterpriseLinkInviteMutation,
	useUnlinkEnterpriseMutation,
} from "@/features/enterprises/api/enterprises.hooks"
import {
	changeParentOptions,
	formatManilaDate,
	formatManilaDateTime,
	inFlightTotal,
	linkImpactSentence,
	plural,
	unlinkWarning,
} from "@/features/enterprises/lib/enterprise-copy"

const ROOT = "__root__"

function friendlyMoveError(message: string): string {
	if (/deeper|depth|3 levels/i.test(message)) return "This move would go deeper than 3 levels."
	if (/loop|cycle|under itself/i.test(message)) return "This move would create a cycle."
	return message
}

/** §4.3: platform admin re-parents an enterprise with a searchable picker and impact preview. */
export function ChangeParentDialog({
	target,
	enterprises,
	canChooseRoot,
	onClose,
}: {
	target: Enterprise | null
	enterprises: Enterprise[]
	canChooseRoot: boolean
	onClose: () => void
}) {
	const move = useMoveEnterpriseMutation()
	const [choice, setChoice] = React.useState<string | null>(null)
	const [error, setError] = React.useState<string | null>(null)
	const options = target ? changeParentOptions(enterprises, target) : []
	const parentId = choice && choice !== ROOT ? choice : null
	const impactQ = useEnterpriseLinkImpactQuery(target?.id ?? null, parentId, Boolean(choice))
	const impact = impactQ.data

	React.useEffect(() => {
		setChoice(null)
		setError(null)
	}, [target?.id])

	async function submit() {
		if (!target || !choice) return
		setError(null)
		try {
			await move.mutateAsync({ id: target.id, parentId })
			toast.success(
				parentId
					? `${target.name} is now under ${options.find(o => o.id === parentId)?.name ?? "its new parent"}.`
					: `${target.name} is now a root enterprise.`
			)
			onClose()
		} catch (err) {
			const message = friendlyMoveError(getOrpcMutationErrorMessage(err, "Failed to change parent"))
			setError(message)
			toast.error(message)
		}
	}

	return (
		<Dialog open={Boolean(target)} onOpenChange={open => !open && onClose()}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Change parent for {target?.name}</DialogTitle>
					<DialogDescription>
						Choose a new parent. Only active enterprises that would not create a cycle or go deeper
						than 3 levels are listed. Root is available to Super Admin only.
					</DialogDescription>
				</DialogHeader>
				<Command className="rounded-lg border">
					<CommandInput placeholder="Search enterprises…" aria-label="Search parents" />
					<CommandList className="max-h-56">
						<CommandEmpty>No enterprises match your search.</CommandEmpty>
						<CommandGroup>
							{canChooseRoot && target?.parentId ? (
								<CommandItem
									value="Root (no parent)"
									data-checked={choice === ROOT}
									onSelect={() => setChoice(ROOT)}
									className="data-[checked=true]:bg-primary/10 data-[checked=true]:text-primary dark:data-[checked=true]:text-foreground"
								>
									Root (no parent)
								</CommandItem>
							) : null}
							{options.map(option => (
								<CommandItem
									key={option.id}
									value={`${option.name} ${option.id}`}
									data-checked={choice === option.id}
									onSelect={() => setChoice(option.id)}
									className="data-[checked=true]:bg-primary/10 data-[checked=true]:text-primary dark:data-[checked=true]:text-foreground"
								>
									<span className="truncate">{option.name}</span>
									<span className="text-muted-foreground ml-auto text-xs">
										Level {option.depth + 1}
									</span>
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>
				{choice ? (
					<div className="bg-muted/40 space-y-1 rounded-lg p-3 text-sm">
						<p className="text-foreground font-medium">Impact</p>
						{impactQ.isPending ? (
							<p className="text-muted-foreground">Checking…</p>
						) : impact ? (
							<>
								<p className="text-muted-foreground">{linkImpactSentence(impact)}</p>
								{!parentId && inFlightTotal(impact) > 0 ? (
									<p className="text-muted-foreground">{unlinkWarning(inFlightTotal(impact))}</p>
								) : null}
								{!impact.allowed && impact.reason ? (
									<p className="text-red-700 dark:text-red-300">{impact.reason}</p>
								) : null}
							</>
						) : (
							<p className="text-muted-foreground">Impact preview is unavailable.</p>
						)}
					</div>
				) : null}
				{error ? (
					<p role="alert" className="text-sm text-red-700 dark:text-red-300">
						{error}
					</p>
				) : null}
				<DialogFooter>
					<Button variant="outline" onClick={onClose}>
						Cancel
					</Button>
					<Button
						onClick={() => void submit()}
						disabled={!choice || move.isPending || impact?.allowed === false}
					>
						{move.isPending ? "Changing…" : "Change parent"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

export type UnlinkMode = "unlink" | "leave" | "release"

/** §4.4 / §6.3: unlink (platform), leave parent (child admin) or release child (parent admin). */
export function UnlinkEnterpriseDialog({
	target,
	mode,
	onClose,
}: {
	target: Enterprise | null
	mode: UnlinkMode
	onClose: () => void
}) {
	const unlink = useUnlinkEnterpriseMutation()
	const impactQ = useEnterpriseLinkImpactQuery(target?.id ?? null, null, Boolean(target))
	const impact = impactQ.data
	const parent = impact?.currentParentName ?? "its parent"
	const child = target?.name ?? ""
	const total = impact ? inFlightTotal(impact) : 0

	const title =
		mode === "leave"
			? `Leave ${parent}?`
			: mode === "release"
				? `Release ${child} from ${parent}?`
				: `Unlink ${child} from ${parent}?`

	return (
		<AlertDialog open={Boolean(target)} onOpenChange={open => !open && onClose()}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{title}</AlertDialogTitle>
					<AlertDialogDescription>
						{child} will become a root enterprise. {parent} clients will no longer see {child}{" "}
						notaries for new requests.
						{mode === "leave" ? ` ${parent}'s admin will no longer manage this enterprise.` : ""}
					</AlertDialogDescription>
				</AlertDialogHeader>
				{impactQ.isPending ? (
					<p className="text-muted-foreground text-sm">Counting in-progress jobs…</p>
				) : impact ? (
					<div className="space-y-3">
						<div className="grid grid-cols-2 gap-2">
							<div className="bg-card rounded-lg border p-3">
								<p className="text-foreground text-lg font-semibold tabular-nums">
									{impact.inFlight.appointments}
								</p>
								<p className="text-muted-foreground text-xs">In-progress bookings</p>
							</div>
							<div className="bg-card rounded-lg border p-3">
								<p className="text-foreground text-lg font-semibold tabular-nums">
									{impact.inFlight.reviews}
								</p>
								<p className="text-muted-foreground text-xs">Open document reviews</p>
							</div>
						</div>
						<div className="flex gap-2 rounded-lg bg-amber-500/10 p-3 text-sm">
							<HugeiconsIcon
								icon={Alert02Icon}
								strokeWidth={2}
								className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400"
							/>
							<p className="text-foreground">
								{unlinkWarning(total)} Clients of {parent} will see: &ldquo;{child} notaries are no
								longer available for new requests.&rdquo;
							</p>
						</div>
					</div>
				) : null}
				<AlertDialogFooter>
					<AlertDialogCancel>Cancel</AlertDialogCancel>
					<AlertDialogAction
						variant="destructive"
						disabled={unlink.isPending || !target}
						onClick={() => {
							if (!target) return
							void unlink
								.mutateAsync(target.id)
								.then(() => {
									toast.success(`${target.name} is now a root enterprise.`)
									onClose()
								})
								.catch(error =>
									toast.error(getOrpcMutationErrorMessage(error, "Failed to unlink enterprise"))
								)
						}}
					>
						{unlink.isPending
							? "Unlinking…"
							: mode === "leave"
								? "Leave parent"
								: mode === "release"
									? `Release ${child}`
									: "Unlink"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}

/** §6.1: enterprise admin invites a root enterprise's owner by email. */
export function AddDepartmentDialog({
	parent,
	open,
	onOpenChange,
}: {
	parent: Enterprise | null
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const create = useCreateEnterpriseLinkInviteMutation()
	const [email, setEmail] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)

	async function submit() {
		if (!parent) return
		const trimmed = email.trim()
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
			setError("Enter a valid email.")
			return
		}
		setError(null)
		try {
			await create.mutateAsync({ parentId: parent.id, email: trimmed })
			toast.success(`Invite sent to ${trimmed}.`)
			setEmail("")
			onOpenChange(false)
		} catch (err) {
			setError(getOrpcMutationErrorMessage(err, "Failed to send invite"))
		}
	}

	return (
		<Dialog
			open={open}
			onOpenChange={next => {
				onOpenChange(next)
				if (!next) {
					setEmail("")
					setError(null)
				}
			}}
		>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Add a department to {parent?.name}</DialogTitle>
					<DialogDescription>
						We&apos;ll email the department&apos;s owner. The enterprises are linked only after they
						accept while signed in. Only a root enterprise can be invited.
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
						<Label htmlFor="department-admin-email">Department admin email</Label>
						<Input
							id="department-admin-email"
							type="email"
							value={email}
							aria-invalid={Boolean(error)}
							aria-describedby={error ? "department-admin-email-error" : undefined}
							onChange={event => setEmail(event.target.value)}
						/>
						{error ? (
							<p
								id="department-admin-email-error"
								role="alert"
								className="text-sm text-red-700 dark:text-red-300"
							>
								{error}
							</p>
						) : null}
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							Cancel
						</Button>
						<Button type="submit" disabled={create.isPending || !parent}>
							{create.isPending ? "Sending…" : "Send invite"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}

/** §6.1 pending-invites card under the enterprise-admin tree. */
export function PendingDepartmentInvitesCard({ parent }: { parent: Enterprise }) {
	const invitesQ = useEnterpriseLinkInvitesQuery(parent.id)
	const resend = useResendEnterpriseLinkInviteMutation()
	const cancel = useCancelEnterpriseLinkInviteMutation()
	const rows = (invitesQ.data ?? []).filter(
		row => row.status === "pending" || row.status === "expired"
	)
	if (invitesQ.isPending || rows.length === 0) return null

	return (
		<Card>
			<CardHeader>
				<CardTitle>Pending department invites</CardTitle>
				<p className="text-muted-foreground text-sm">
					{plural(rows.length, "invite")} from {parent.name}. Times are Asia/Manila.
				</p>
			</CardHeader>
			<CardContent>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Department admin</TableHead>
							<TableHead>Enterprise</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Sent</TableHead>
							<TableHead>Expires</TableHead>
							<TableHead className="text-right">Actions</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{rows.map(row => (
							<TableRow key={row.id}>
								<TableCell className="text-sm">{row.inviteeEmail}</TableCell>
								<TableCell className="text-sm">{row.childName ?? "—"}</TableCell>
								<TableCell>
									<Badge variant="outline">
										{row.status === "pending" ? "Pending" : "Expired"}
									</Badge>
								</TableCell>
								<TableCell className="text-muted-foreground text-sm">
									{formatManilaDateTime(row.createdAt)}
								</TableCell>
								<TableCell className="text-muted-foreground text-sm">
									{formatManilaDate(row.expiresAt)}
								</TableCell>
								<TableCell className="text-right">
									<div className="flex justify-end gap-2">
										<Button
											variant="outline"
											size="sm"
											disabled={resend.isPending}
											onClick={() =>
												void resend
													.mutateAsync(row.id)
													.then(() => toast.success(`Invite resent to ${row.inviteeEmail}.`))
													.catch(error =>
														toast.error(
															getOrpcMutationErrorMessage(error, "Failed to resend invite")
														)
													)
											}
										>
											Resend
										</Button>
										<Button
											variant="destructive"
											size="sm"
											disabled={cancel.isPending}
											onClick={() =>
												void cancel
													.mutateAsync(row.id)
													.then(() => toast.success("Invite cancelled"))
													.catch(error =>
														toast.error(
															getOrpcMutationErrorMessage(error, "Failed to cancel invite")
														)
													)
											}
										>
											Cancel
										</Button>
									</div>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</CardContent>
		</Card>
	)
}

/** §6.3 banner on a child enterprise: shows the parent (which the child admin can't list). */
export function ParentBanner({
	enterprise,
	onLeave,
}: {
	enterprise: Enterprise
	onLeave: () => void
}) {
	const impactQ = useEnterpriseLinkImpactQuery(enterprise.id, null)
	const parentName = impactQ.data?.currentParentName
	if (!parentName) return null
	return (
		<div className="bg-primary/8 flex flex-wrap items-center justify-between gap-3 rounded-lg p-4">
			<div className="space-y-1">
				<p className="text-foreground text-sm font-medium">Parent: {parentName}</p>
				<p className="text-muted-foreground text-sm">
					You can leave at any time. In-progress bookings with {parentName} clients can still
					finish.
				</p>
			</div>
			<Button variant="destructive" size="sm" onClick={onLeave}>
				Leave parent
			</Button>
		</div>
	)
}
