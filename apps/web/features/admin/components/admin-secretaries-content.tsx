"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { toast } from "sonner"

import type { AdminSecretary } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/core/components/ui/dialog"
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
import {
	useAdminSecretariesQuery,
	useCreateSecretaryMutation,
	useDeactivateSecretaryMutation,
} from "@/features/admin/api/admin.hooks"

export function AdminSecretariesContent() {
	const secretaries = useAdminSecretariesQuery()
	const createSecretary = useCreateSecretaryMutation()
	const deactivateSecretary = useDeactivateSecretaryMutation()
	const [name, setName] = React.useState("")
	const [email, setEmail] = React.useState("")
	const [temporaryPassword, setTemporaryPassword] = React.useState<string | null>(null)

	async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		try {
			const result = await createSecretary.mutateAsync({ name, email })
			setName("")
			setEmail("")
			setTemporaryPassword(result.temporaryPassword)
			toast.success("Secretary account created")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not create secretary")
		}
	}

	async function copyTemporaryPassword() {
		if (!temporaryPassword) return
		await navigator.clipboard.writeText(temporaryPassword)
		toast.success("Temporary password copied")
	}

	return (
		<div className="space-y-6">
			<div className="flex justify-end">
				<Dialog>
					<DialogTrigger nativeButton={false} render={<Button type="button" />}>
						Create secretary
					</DialogTrigger>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>Create secretary</DialogTitle>
							<DialogDescription>
								The generated temporary password is shown once after creation.
							</DialogDescription>
						</DialogHeader>
						<form className="space-y-4" onSubmit={handleCreate}>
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
							<Button
								type="submit"
								disabled={createSecretary.isPending || !name.trim() || !email.trim()}
							>
								{createSecretary.isPending ? "Creating..." : "Create"}
							</Button>
						</form>
					</DialogContent>
				</Dialog>
			</div>

			{temporaryPassword ? (
				<Card>
					<CardHeader>
						<CardTitle>Temporary Password</CardTitle>
					</CardHeader>
					<CardContent className="flex flex-wrap items-center gap-3">
						<code className="bg-muted rounded px-3 py-2 font-mono text-sm">
							{temporaryPassword}
						</code>
						<Button type="button" variant="outline" onClick={() => void copyTemporaryPassword()}>
							Copy
						</Button>
						<Button type="button" variant="ghost" onClick={() => setTemporaryPassword(null)}>
							Dismiss
						</Button>
					</CardContent>
				</Card>
			) : null}

			<Card>
				<CardHeader>
					<CardTitle>Secretary Accounts</CardTitle>
				</CardHeader>
				<CardContent>
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Secretary</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Assigned ENPs</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{secretaries.isPending ? (
								<TableRow>
									<TableCell colSpan={4}>
										<Skeleton className="h-8 w-full" />
									</TableCell>
								</TableRow>
							) : null}
							{!secretaries.isPending && !secretaries.data?.length ? (
								<TableRow>
									<TableCell colSpan={4} className="text-muted-foreground h-24 text-center text-sm">
										No secretary accounts.
									</TableCell>
								</TableRow>
							) : null}
							{secretaries.data?.map(secretary => (
								<SecretaryRow
									key={secretary.id}
									secretary={secretary}
									onDeactivate={() => deactivateSecretary.mutate(secretary.id)}
									deactivating={deactivateSecretary.isPending}
								/>
							))}
						</TableBody>
					</Table>
				</CardContent>
			</Card>
		</div>
	)
}

function SecretaryRow({
	secretary,
	deactivating,
	onDeactivate,
}: {
	secretary: AdminSecretary
	deactivating: boolean
	onDeactivate: () => void
}) {
	const activeAssignments = secretary.assignments.filter(assignment => assignment.active)

	return (
		<TableRow>
			<TableCell>
				<div className="space-y-0.5">
					<p className="font-medium">{secretary.name}</p>
					<p className="text-muted-foreground text-xs">{secretary.email}</p>
				</div>
			</TableCell>
			<TableCell>
				<Badge variant={secretary.isActive ? "default" : "destructive"}>
					{secretary.isActive ? "Active" : "Inactive"}
				</Badge>
			</TableCell>
			<TableCell>
				<div className="flex max-w-md flex-wrap gap-2">
					{activeAssignments.length === 0 ? (
						<span className="text-muted-foreground text-sm">No active assignments</span>
					) : null}
					{activeAssignments.map(assignment => (
						<Badge key={assignment.id} variant="secondary">
							{assignment.enpName}
						</Badge>
					))}
				</div>
			</TableCell>
			<TableCell className="text-right">
				<div className="flex justify-end gap-2">
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={!secretary.isActive}
						nativeButton={false}
						render={
							<Link
								href={`/admin/secretaries/${secretary.id}/assignments` as Route}
							/>
						}
					>
						Manage ENPs
					</Button>
					<Button
						type="button"
						variant="destructive"
						size="sm"
						disabled={!secretary.isActive || deactivating}
						onClick={onDeactivate}
					>
						Deactivate
					</Button>
				</div>
			</TableCell>
		</TableRow>
	)
}
