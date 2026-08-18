"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	Add01Icon,
	Copy01Icon,
	Loading03Icon,
	MoreHorizontalCircle01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { AdminCreateSecretaryResult, AdminSecretary } from "@repo/contracts"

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
	DropdownMenuSeparator,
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

function SecretaryStatusBadge({ secretary }: { secretary: AdminSecretary }) {
	return (
		<Badge variant={secretary.isActive ? "default" : "destructive"}>
			{secretary.isActive ? "Active" : "Deactivated"}
		</Badge>
	)
}

function TemporaryPasswordPanel({
	result,
	onDismiss,
}: {
	result: AdminCreateSecretaryResult
	onDismiss: () => void
}) {
	async function copyPassword() {
		try {
			await navigator.clipboard.writeText(result.temporaryPassword)
			toast.success("Temporary password copied")
		} catch {
			toast.error("Could not copy temporary password")
		}
	}

	return (
		<Card className="border-primary/40 bg-primary/5">
			<CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
				<div className="space-y-1">
					<CardTitle className="text-base">Temporary password</CardTitle>
					<p className="text-muted-foreground text-sm">
						Shown once for {result.name}. Share it through a secure channel.
					</p>
				</div>
				<Button variant="ghost" size="sm" onClick={onDismiss}>
					Dismiss
				</Button>
			</CardHeader>
			<CardContent>
				<div className="flex flex-wrap items-center gap-2">
					<code className="bg-background flex-1 rounded-md border px-3 py-2 font-mono text-sm break-all">
						{result.temporaryPassword}
					</code>
					<Button type="button" variant="outline" onClick={() => void copyPassword()}>
						<HugeiconsIcon icon={Copy01Icon} className="size-4" strokeWidth={2} />
						Copy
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

	const [createOpen, setCreateOpen] = React.useState(false)
	const [name, setName] = React.useState("")
	const [email, setEmail] = React.useState("")
	const [lastCreated, setLastCreated] = React.useState<AdminCreateSecretaryResult | null>(null)
	const [deactivateTarget, setDeactivateTarget] = React.useState<AdminSecretary | null>(null)

	const activeCount = secretaries.filter(secretary => secretary.isActive).length
	const assignmentCount = secretaries.reduce(
		(total, secretary) => total + secretary.activeAssignmentCount,
		0
	)

	async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		try {
			const result = await createSecretary.mutateAsync({ name, email })
			setLastCreated(result)
			setName("")
			setEmail("")
			setCreateOpen(false)
			toast.success("Secretary account created")
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not create secretary"))
		}
	}

	async function handleDeactivate() {
		if (!deactivateTarget) return
		try {
			await deactivateSecretary.mutateAsync(deactivateTarget.id)
			toast.success("Secretary deactivated")
			setDeactivateTarget(null)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not deactivate secretary"))
		}
	}

	return (
		<div className="space-y-6">
			{lastCreated ? (
				<TemporaryPasswordPanel result={lastCreated} onDismiss={() => setLastCreated(null)} />
			) : null}

			<div className="grid gap-4 sm:grid-cols-3">
				<KpiTile label="Secretaries" value={secretaries.length} />
				<KpiTile label="Active" value={activeCount} />
				<KpiTile label="Active assignments" value={assignmentCount} />
			</div>

			<Card>
				<CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
					<CardTitle>Secretary accounts</CardTitle>
					<Button type="button" onClick={() => setCreateOpen(true)}>
						<HugeiconsIcon icon={Add01Icon} className="size-4" strokeWidth={2} />
						New secretary
					</Button>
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
									<TableHead>Status</TableHead>
									<TableHead>Assigned ENPs</TableHead>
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
												<SecretaryStatusBadge secretary={secretary} />
											</TableCell>
											<TableCell>
												<div className="flex max-w-lg flex-wrap gap-1.5">
													{secretary.assignments.length > 0 ? (
														secretary.assignments.slice(0, 4).map(assignment => (
															<Badge
																key={assignment.id}
																variant="secondary"
																className="font-normal"
															>
																{assignment.enpName}
															</Badge>
														))
													) : (
														<span className="text-muted-foreground text-sm">None</span>
													)}
													{secretary.assignments.length > 4 ? (
														<Badge variant="outline">+{secretary.assignments.length - 4}</Badge>
													) : null}
												</div>
											</TableCell>
											<TableCell className="text-sm">{formatDate(secretary.createdAt)}</TableCell>
											<TableCell className="text-right">
												<DropdownMenu>
													<DropdownMenuTrigger
														render={
															<Button
																variant="ghost"
																size="icon"
																aria-label="Secretary actions"
																nativeButton={false}
															/>
														}
													>
														<HugeiconsIcon
															icon={MoreHorizontalCircle01Icon}
															className="size-4"
															strokeWidth={2}
														/>
													</DropdownMenuTrigger>
													<DropdownMenuContent align="end">
														{secretary.isActive ? (
															<DropdownMenuItem
																render={
																	<Link
																		href={`/admin/secretaries/${secretary.id}/assignments` as Route}
																	/>
																}
															>
																Manage assignments
															</DropdownMenuItem>
														) : null}
														<DropdownMenuSeparator />
														<DropdownMenuItem
															disabled={!secretary.isActive}
															onClick={() => setDeactivateTarget(secretary)}
														>
															Deactivate
														</DropdownMenuItem>
													</DropdownMenuContent>
												</DropdownMenu>
											</TableCell>
										</TableRow>
									))}
								{!secretariesQ.isPending && !secretariesQ.isError && secretaries.length === 0 ? (
									<TableRow>
										<TableCell colSpan={5} className="text-muted-foreground py-8 text-center">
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
							<DialogTitle>Create secretary</DialogTitle>
							<DialogDescription>
								The account receives a one-time temporary password after creation.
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
								{createSecretary.isPending ? "Creating..." : "Create"}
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
						<AlertDialogTitle>Deactivate secretary?</AlertDialogTitle>
						<AlertDialogDescription>
							This blocks the account and removes its active ENP assignments.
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
							{deactivateSecretary.isPending ? "Deactivating..." : "Deactivate"}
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
				<Skeleton className="h-5 w-16 rounded-full" />
			</TableCell>
			<TableCell>
				<Skeleton className="h-5 w-48" />
			</TableCell>
			<TableCell>
				<Skeleton className="h-4 w-20" />
			</TableCell>
			<TableCell className="text-right">
				<Skeleton className="ml-auto size-8" />
			</TableCell>
		</TableRow>
	))
}
