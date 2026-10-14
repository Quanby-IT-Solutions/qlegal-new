"use client"

import * as React from "react"
import { toast } from "sonner"

import type { AdminDoconchainParentOrgSyncItem } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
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
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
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
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAdminDoconchainParentOrgQuery,
	useSyncAdminDoconchainParentOrgMembersMutation,
} from "@/features/admin/api/admin.hooks"
import { env } from "@/env"

const STATUS_VARIANT: Record<
	AdminDoconchainParentOrgSyncItem["status"],
	"default" | "secondary" | "destructive" | "outline"
> = {
	joined: "default",
	already_member: "secondary",
	skipped_not_configured: "outline",
	skipped_no_email: "outline",
	failed: "destructive",
}

function parseEmails(raw: string): string[] {
	return [
		...new Set(
			raw
				.split(/[\n,;]+/)
				.map(line => line.trim().toLowerCase())
				.filter(Boolean)
		),
	]
}

export function AdminDoconchainParentOrgSyncContent() {
	const parentOrgQ = useAdminDoconchainParentOrgQuery()
	const syncMutation = useSyncAdminDoconchainParentOrgMembersMutation()
	const [singleEmail, setSingleEmail] = React.useState("")
	const [bulkEmails, setBulkEmails] = React.useState("")
	const [syncAllOpen, setSyncAllOpen] = React.useState(false)
	const [results, setResults] = React.useState<AdminDoconchainParentOrgSyncItem[]>([])

	const parentOrg = parentOrgQ.data
	const configuredOrgId = parentOrg?.organization?.id ?? "—"

	const runSync = async (input: {
		emails?: string[]
		syncAllNonDeleted?: boolean
		limit?: number
	}) => {
		try {
			const response = await syncMutation.mutateAsync(input)
			setResults(response.results)
			const joined = response.results.filter(r => r.status === "joined").length
			const failed = response.results.filter(r => r.status === "failed").length
			toast.success(
				`Document Vault sync finished: ${joined} joined, ${failed} failed, ${response.results.length} total`
			)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Document Vault parent-org sync failed"))
		}
	}

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle>Configured parent organization</CardTitle>
					<CardDescription>
						Uses backend env (<code className="text-xs">DOCONCHAIN_ORGANIZATION_ID</code>,{" "}
						<code className="text-xs">DOCONCHAIN_API_URL</code>). Currently{" "}
						{env.NEXT_PUBLIC_API_BASE_URL}.
					</CardDescription>
				</CardHeader>
				<CardContent>
					{parentOrgQ.isLoading ? (
						<Skeleton className="h-16 w-full" />
					) : parentOrgQ.isError ? (
						<p className="text-destructive text-sm">Could not load Document Vault parent org.</p>
					) : (
						<div className="grid gap-2 text-sm sm:grid-cols-2">
							<p>
								<span className="text-muted-foreground">Org ID:</span>{" "}
								<span className="font-medium">{configuredOrgId}</span>
							</p>
							<p>
								<span className="text-muted-foreground">Name:</span>{" "}
								<span className="font-medium">{parentOrg?.organization?.name ?? "—"}</span>
							</p>
							<p>
								<span className="text-muted-foreground">Credits remaining:</span>{" "}
								<span className="font-medium">
									{parentOrg?.credits?.remaining?.toLocaleString() ?? "—"}
								</span>
							</p>
							{parentOrg?.error ? (
								<p className="text-destructive sm:col-span-2">{parentOrg.error}</p>
							) : null}
						</div>
					)}
				</CardContent>
			</Card>

			<div className="grid gap-6 lg:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Sync one user</CardTitle>
						<CardDescription>
							Auto-join a {brand.shortName} account into the configured Document Vault parent org
							(prelive backfill).
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						<div className="space-y-2">
							<Label htmlFor="dc-single-email">Email</Label>
							<Input
								id="dc-single-email"
								type="email"
								placeholder="user@example.com"
								value={singleEmail}
								onChange={e => setSingleEmail(e.target.value)}
							/>
						</div>
						<Button
							disabled={syncMutation.isPending || !singleEmail.trim()}
							onClick={() => void runSync({ emails: [singleEmail.trim()] })}
						>
							{syncMutation.isPending ? "Syncing…" : "Sync user"}
						</Button>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Sync multiple users</CardTitle>
						<CardDescription>One email per line (max 200 per run).</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						<div className="space-y-2">
							<Label htmlFor="dc-bulk-emails">Emails</Label>
							<Textarea
								id="dc-bulk-emails"
								placeholder={"alice@example.com\nbob@example.com"}
								rows={6}
								value={bulkEmails}
								onChange={e => setBulkEmails(e.target.value)}
							/>
						</div>
						<Button
							disabled={syncMutation.isPending || parseEmails(bulkEmails).length === 0}
							onClick={() => void runSync({ emails: parseEmails(bulkEmails) })}
						>
							{syncMutation.isPending ? "Syncing…" : "Sync listed users"}
						</Button>
					</CardContent>
				</Card>
			</div>

			<Card>
				<CardHeader className="flex flex-row items-start justify-between gap-4">
					<div>
						<CardTitle>Sync all active users</CardTitle>
						<CardDescription>
							Processes up to 100 non-deleted {brand.shortName} users (newest first). Use after
							switching staging to prelive.
						</CardDescription>
					</div>
					<Button
						variant="destructive"
						disabled={syncMutation.isPending}
						onClick={() => setSyncAllOpen(true)}
					>
						Sync all (100)
					</Button>
				</CardHeader>
			</Card>

			{results.length > 0 ? (
				<Card>
					<CardHeader>
						<CardTitle>Last sync results</CardTitle>
						<CardDescription>{results.length} users processed</CardDescription>
					</CardHeader>
					<CardContent>
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Email</TableHead>
									<TableHead>Status</TableHead>
									<TableHead>Message</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{results.map(result => (
									<TableRow key={result.email}>
										<TableCell className="font-medium">{result.email}</TableCell>
										<TableCell>
											<Badge variant={STATUS_VARIANT[result.status]}>
												{result.status.replaceAll("_", " ")}
											</Badge>
										</TableCell>
										<TableCell className="text-muted-foreground text-sm">
											{result.message ?? "—"}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</CardContent>
				</Card>
			) : null}

			<AlertDialog open={syncAllOpen} onOpenChange={setSyncAllOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Sync all active users?</AlertDialogTitle>
						<AlertDialogDescription>
							This will attempt to auto-join up to 100 non-deleted {brand.shortName} users into
							Document Vault org {configuredOrgId}. Failures may occur if prelive seats are
							exhausted.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => {
								setSyncAllOpen(false)
								void runSync({ syncAllNonDeleted: true, limit: 100 })
							}}
						>
							Run sync
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	)
}
