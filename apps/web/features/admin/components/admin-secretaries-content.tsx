"use client"

import * as React from "react"
import {
	Add01Icon,
	Copy01Icon,
	Loading03Icon,
	MoreHorizontalCircle01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { AdminCreateSecretaryResult, AdminSecretary, SecretaryKind } from "@repo/contracts"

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
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Skeleton } from "@/core/components/ui/skeleton"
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
	useAdminSecretariesQuery,
	useCreateAdminSecretaryMutation,
	useDeactivateAdminSecretaryMutation,
} from "@/features/admin/api/admin.hooks"

function formatDate(value: string): string {
	const d = new Date(value)
	if (Number.isNaN(d.getTime())) return value.slice(0, 10)
	return d.toLocaleDateString()
}

const SECRETARY_KIND_COPY: Record<SecretaryKind, { label: string; description: string }> = {
	enp: {
		label: "ENP Secretary",
		description:
			"Legal secretary for the sub-org's ENPs. Can add signers, plot fields, and create projects, but cannot send quotes.",
	},
	enterprise: {
		label: "Enterprise Secretary",
		description: "View-only access to the sub-org's appointments and document reviews.",
	},
}

function SecretaryKindBadge({ kind }: { kind: SecretaryKind }) {
	return (
		<Badge variant={kind === "enp" ? "secondary" : "outline"}>
			{SECRETARY_KIND_COPY[kind].label}
		</Badge>
	)
}

function SecretaryStatusBadge({ secretary }: { secretary: AdminSecretary }) {
	if (secretary.invitePending) return <Badge variant="outline">Invite pending</Badge>
	return (
		<Badge variant={secretary.isActive ? "default" : "destructive"}>
			{secretary.isActive ? "Active" : "Deactivated"}
		</Badge>
	)
}

function secretarySignupUrl(email: string): string {
	return `${window.location.origin}/register?email=${encodeURIComponent(email)}`
}

function InviteSentPanel({
	result,
	onDismiss,
}: {
	result: AdminCreateSecretaryResult
	onDismiss: () => void
}) {
	const signupUrl = secretarySignupUrl(result.email)

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(signupUrl)
			toast.success("Sign-up link copied")
		} catch {
			toast.error("Could not copy sign-up link")
		}
	}

	return (
		<Card className="border-primary/40 bg-primary/5">
			<CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
				<div className="space-y-1">
					<CardTitle className="text-base">Invite sent to {result.email}</CardTitle>
					<p className="text-muted-foreground text-sm">
						{result.name} becomes a {SECRETARY_KIND_COPY[result.kind].label} after signing up
						with this email, either with a password or with Google. The invite expires in 7 days.
					</p>
				</div>
				<Button variant="ghost" size="sm" onClick={onDismiss}>
					Dismiss
				</Button>
			</CardHeader>
			<CardContent>
				<div className="flex flex-wrap items-center gap-2">
					<code className="bg-background flex-1 rounded-md border px-3 py-2 font-mono text-sm break-all">
						{signupUrl}
					</code>
					<Button type="button" variant="outline" onClick={() => void copyLink()}>
						<HugeiconsIcon icon={Copy01Icon} className="size-4" strokeWidth={2} />
						Copy link
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}

export function AdminSecretariesContent() {
	const secretariesQ = useAdminSecretariesQuery()
	const createSecretary = useCreateAdminSecretaryMutation()
	const deactivateSecretary = useDeactivateAdminSecretaryMutation()
	const secretaries = secretariesQ.data ?? []

	const [createKind, setCreateKind] = React.useState<SecretaryKind | null>(null)
	const createOpen = createKind !== null
	const setCreateOpen = (open: boolean) => {
		if (!open) setCreateKind(null)
	}
	const [name, setName] = React.useState("")
	const [email, setEmail] = React.useState("")
	const [lastCreated, setLastCreated] = React.useState<AdminCreateSecretaryResult | null>(null)
	const [deactivateTarget, setDeactivateTarget] = React.useState<AdminSecretary | null>(null)

	const activeCount = secretaries.filter(
		secretary => secretary.isActive && !secretary.invitePending
	).length

	async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		if (!createKind) return
		try {
			const result = await createSecretary.mutateAsync({ name, email, kind: createKind })
			setLastCreated(result)
			setName("")
			setEmail("")
			setCreateOpen(false)
			toast.success(`${SECRETARY_KIND_COPY[createKind].label} invite sent to ${result.email}`)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not invite secretary"))
		}
	}

	async function handleDeactivate() {
		if (!deactivateTarget) return
		try {
			await deactivateSecretary.mutateAsync(deactivateTarget.id)
			toast.success(deactivateTarget.invitePending ? "Invite revoked" : "Secretary deactivated")
			setDeactivateTarget(null)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not deactivate secretary"))
		}
	}

	return (
		<div className="space-y-6">
			{lastCreated ? (
				<InviteSentPanel result={lastCreated} onDismiss={() => setLastCreated(null)} />
			) : null}

			<div className="grid gap-4 sm:grid-cols-3">
				<KpiTile label="Secretaries" value={secretaries.length} />
				<KpiTile label="Active" value={activeCount} />
				<KpiTile label="Covered ENPs" value={secretaries[0]?.coveredEnpCount ?? 0} />
			</div>

			<Card>
				<CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
					<CardTitle>Secretary accounts</CardTitle>
					<div className="flex flex-wrap gap-2">
						<Button type="button" onClick={() => setCreateKind("enp")}>
							<HugeiconsIcon icon={Add01Icon} className="size-4" strokeWidth={2} />
							Create ENP Secretary
						</Button>
						<Button type="button" variant="outline" onClick={() => setCreateKind("enterprise")}>
							<HugeiconsIcon icon={Add01Icon} className="size-4" strokeWidth={2} />
							Create Enterprise Secretary
						</Button>
					</div>
				</CardHeader>
				<CardContent className="space-y-4">
					{secretariesQ.isError ? (
						<div className="bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-sm">
							<span>
								{secretariesQ.error instanceof Error
									? secretariesQ.error.message
									: "Failed to load secretaries"}
							</span>
							<Button variant="outline" size="sm" onClick={() => secretariesQ.refetch()}>
								Retry
							</Button>
						</div>
					) : null}

					<div className="overflow-x-auto rounded-lg border">
						<Table>
							<TableHeader>
								<TableRow className="hover:bg-transparent">
									<TableHead className="min-w-[14rem]">Secretary</TableHead>
									<TableHead>Type</TableHead>
									<TableHead>Status</TableHead>
									<TableHead>Sub-organization</TableHead>
									<TableHead>Covered ENPs</TableHead>
									<TableHead>Created</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{secretariesQ.isPending ? <SecretaryRowsSkeleton /> : null}
								{!secretariesQ.isPending &&
									secretaries.map(secretary => (
										<TableRow key={secretary.id}>
											<TableCell>
												<div className="space-y-0.5">
													<p className="font-medium">{secretary.name}</p>
													<p className="text-muted-foreground text-xs">{secretary.email}</p>
												</div>
											</TableCell>
											<TableCell>
												<SecretaryKindBadge kind={secretary.kind} />
											</TableCell>
											<TableCell>
												<SecretaryStatusBadge secretary={secretary} />
											</TableCell>
											<TableCell className="text-sm">{secretary.subOrgName}</TableCell>
											<TableCell>
												<Badge variant="secondary">{secretary.coveredEnpCount}</Badge>
											</TableCell>
											<TableCell className="text-sm">{formatDate(secretary.createdAt)}</TableCell>
											<TableCell className="text-right">
												<DropdownMenu>
													<DropdownMenuTrigger
														render={
															<Button variant="ghost" size="icon" aria-label="Secretary actions" />
														}
													>
														<HugeiconsIcon
															icon={MoreHorizontalCircle01Icon}
															className="size-4"
															strokeWidth={2}
														/>
													</DropdownMenuTrigger>
													<DropdownMenuContent align="end">
														{secretary.invitePending ? (
															<DropdownMenuItem
																onClick={() => {
																	void navigator.clipboard
																		.writeText(secretarySignupUrl(secretary.email))
																		.then(
																			() => toast.success("Sign-up link copied"),
																			() => toast.error("Could not copy sign-up link")
																		)
																}}
															>
																Copy sign-up link
															</DropdownMenuItem>
														) : null}
														<DropdownMenuItem
															disabled={!secretary.isActive}
															onClick={() => setDeactivateTarget(secretary)}
														>
															{secretary.invitePending ? "Revoke invite" : "Deactivate"}
														</DropdownMenuItem>
													</DropdownMenuContent>
												</DropdownMenu>
											</TableCell>
										</TableRow>
									))}
								{!secretariesQ.isPending && !secretariesQ.isError && secretaries.length === 0 ? (
									<TableRow>
										<TableCell colSpan={7} className="text-muted-foreground py-8 text-center">
											No secretary accounts have been created.
										</TableCell>
									</TableRow>
								) : null}
							</TableBody>
						</Table>
					</div>
				</CardContent>
			</Card>

			<Dialog open={createOpen} onOpenChange={setCreateOpen}>
				<DialogContent>
					<form onSubmit={event => void handleCreate(event)} className="space-y-4">
						<DialogHeader>
							<DialogTitle>
								Create {createKind ? SECRETARY_KIND_COPY[createKind].label : "secretary"}
							</DialogTitle>
							<DialogDescription>
								{createKind ? `${SECRETARY_KIND_COPY[createKind].description} ` : null}
								We email a sign-up link. The account is created when they sign up with this email,
								either with a password or with Google.
							</DialogDescription>
						</DialogHeader>
						<div className="grid gap-4">
							<div className="space-y-2">
								<Label htmlFor="secretary-name">Name</Label>
								<Input
									id="secretary-name"
									value={name}
									onChange={event => setName(event.target.value)}
									required
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="secretary-email">Email</Label>
								<Input
									id="secretary-email"
									type="email"
									value={email}
									onChange={event => setEmail(event.target.value)}
									required
								/>
							</div>
						</div>
						<DialogFooter>
							<Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
								Cancel
							</Button>
							<Button type="submit" disabled={createSecretary.isPending}>
								{createSecretary.isPending ? (
									<HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin" />
								) : null}
								{createSecretary.isPending ? "Sending invite..." : "Send invite"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			<AlertDialog
				open={Boolean(deactivateTarget)}
				onOpenChange={open => {
					if (!open) setDeactivateTarget(null)
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{deactivateTarget?.invitePending ? "Revoke invite?" : "Deactivate secretary?"}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{deactivateTarget?.invitePending
								? "Signing up with this email will no longer make them a secretary of this sub-organization."
								: "This deactivates the secretary account and removes its access to the sub-organization secretary console and data."}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={deactivateSecretary.isPending}>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={deactivateSecretary.isPending}
							onClick={event => {
								event.preventDefault()
								void handleDeactivate()
							}}
						>
							{deactivateSecretary.isPending
								? "Saving..."
								: deactivateTarget?.invitePending
									? "Revoke invite"
									: "Deactivate"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	)
}

function KpiTile({ label, value }: { label: string; value: number }) {
	return (
		<Card>
			<CardContent className="p-4">
				<p className="text-muted-foreground text-xs tracking-wide uppercase">{label}</p>
				<p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
			</CardContent>
		</Card>
	)
}

function SecretaryRowsSkeleton() {
	return Array.from({ length: 4 }).map((_, index) => (
		<TableRow key={index}>
			<TableCell>
				<div className="space-y-2">
					<Skeleton className="h-4 w-40" />
					<Skeleton className="h-3 w-52" />
				</div>
			</TableCell>
			<TableCell>
				<Skeleton className="h-5 w-24 rounded-full" />
			</TableCell>
			<TableCell>
				<Skeleton className="h-5 w-16 rounded-full" />
			</TableCell>
			<TableCell>
				<Skeleton className="h-5 w-48" />
			</TableCell>
			<TableCell>
				<Skeleton className="h-4 w-20" />
			</TableCell>
			<TableCell>
				<Skeleton className="h-4 w-24" />
			</TableCell>
			<TableCell className="text-right">
				<Skeleton className="ml-auto size-8" />
			</TableCell>
		</TableRow>
	))
}
