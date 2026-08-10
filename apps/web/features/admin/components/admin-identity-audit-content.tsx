"use client"

import { toast } from "sonner"

import type { AdminIdentityAudit } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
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
	useAdminIdentityAuditsQuery,
	useReviewIdentityMutation,
} from "@/features/admin/api/admin.hooks"

const STATUS_BADGE: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
	approved: "default",
	pending: "secondary",
	in_progress: "secondary",
	not_started: "outline",
	needs_review: "secondary",
	rejected: "destructive",
	expired: "outline",
}

function formatStatus(status: string): string {
	return status.replaceAll("_", " ")
}

function formatDate(value: string | null): string {
	if (!value) return "—"
	return new Date(value).toLocaleString()
}

function needsManualReview(status: AdminIdentityAudit["status"]): boolean {
	return status === "needs_review" || status === "pending" || status === "in_progress"
}

export function AdminIdentityAuditContent() {
	const auditsQ = useAdminIdentityAuditsQuery()
	const review = useReviewIdentityMutation()
	const audits = (auditsQ.data ?? []) as AdminIdentityAudit[]

	const onReview = (auditId: string, decision: "approve" | "reject") => {
		void review
			.mutateAsync({ auditId, decision })
			.then(() => {
				toast.success(decision === "approve" ? "Verification approved" : "Verification rejected")
			})
			.catch(err => {
				toast.error(getOrpcMutationErrorMessage(err, "Could not update verification"))
			})
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Identity Audit Trail</CardTitle>
			</CardHeader>
			<CardContent>
				{auditsQ.isLoading ? (
					<div className="space-y-2">
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
					</div>
				) : auditsQ.isError ? (
					<p className="text-destructive text-sm">Could not load identity audits.</p>
				) : audits.length === 0 ? (
					<p className="text-muted-foreground text-sm">No identity verification records yet.</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>User</TableHead>
								<TableHead>Email</TableHead>
								<TableHead>Document</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Submitted</TableHead>
								<TableHead>Reviewed</TableHead>
								<TableHead>Notes</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{audits.map(entry => (
								<TableRow key={entry.id}>
									<TableCell className="font-medium">{entry.userName}</TableCell>
									<TableCell className="text-muted-foreground text-sm">{entry.userEmail}</TableCell>
									<TableCell className="text-sm">{entry.documentType}</TableCell>
									<TableCell>
										<Badge variant={STATUS_BADGE[entry.status] ?? "outline"}>
											{formatStatus(entry.status)}
										</Badge>
									</TableCell>
									<TableCell className="text-muted-foreground text-sm">
										{formatDate(entry.submittedAt)}
									</TableCell>
									<TableCell className="text-muted-foreground text-sm">
										{formatDate(entry.reviewedAt)}
									</TableCell>
									<TableCell className="text-muted-foreground max-w-[200px] truncate text-xs">
										{entry.reviewerNotes ?? "—"}
									</TableCell>
									<TableCell className="text-right">
										{needsManualReview(entry.status) ? (
											<div className="flex justify-end gap-2">
												<Button
													size="sm"
													variant="outline"
													disabled={review.isPending}
													onClick={() => onReview(entry.id, "approve")}
												>
													Approve
												</Button>
												<Button
													size="sm"
													variant="destructive"
													disabled={review.isPending}
													onClick={() => onReview(entry.id, "reject")}
												>
													Reject
												</Button>
											</div>
										) : (
											<span className="text-muted-foreground text-xs">—</span>
										)}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				)}
			</CardContent>
		</Card>
	)
}
