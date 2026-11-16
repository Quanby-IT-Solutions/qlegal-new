"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"

import {
	useDecideGovernmentIdReviewMutation,
	useGovernmentIdReviewsQuery,
	type GovernmentIdReviewCase,
} from "../api/government-id-reviews.hooks"

function ReviewRow({ item }: { item: GovernmentIdReviewCase }) {
	const decide = useDecideGovernmentIdReviewMutation()
	const [note, setNote] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)

	async function submit(decision: "approved" | "rejected") {
		setError(null)
		if (decision === "approved" && note.trim().length === 0) {
			setError("Record why this ID with no expiry date was accepted.")
			return
		}
		try {
			await decide.mutateAsync({
				userId: item.userId,
				profileKind: item.profileKind,
				decision,
				note,
			})
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "Could not save the review.")
		}
	}

	return (
		<li className="space-y-3 rounded-lg border p-4">
			<div className="space-y-1">
				<p className="font-medium">{item.name || item.email}</p>
				<p className="text-muted-foreground text-sm">{item.email}</p>
				<p className="text-sm">
					{item.profileKind === "enp" ? "ENP" : "Client"} ·{" "}
					{item.governmentIdType ?? "ID type not on file"} ·{" "}
					{item.governmentIdExpiryKind === "none"
						? "ID type has no expiry date"
						: "OCR did not return an expiry date"}
				</p>
				{item.latestHypervergeTxnId ? (
					<p className="text-muted-foreground text-xs">
						KYC record {item.latestHypervergeTxnId}. The original verification artifacts stay on
						that record.
					</p>
				) : null}
			</div>
			<Input
				value={note}
				onChange={event => setNote(event.target.value)}
				placeholder="Why this dateless ID is accepted, or a note for rejection"
				aria-label="Review note"
			/>
			<div className="flex flex-wrap gap-2">
				<Button type="button" disabled={decide.isPending} onClick={() => void submit("approved")}>
					Approve
				</Button>
				<Button
					type="button"
					variant="outline"
					disabled={decide.isPending}
					onClick={() => void submit("rejected")}
				>
					Reject
				</Button>
			</div>
			{error ? <p className="text-destructive text-sm">{error}</p> : null}
		</li>
	)
}

export function AdminGovernmentIdReviewsContent() {
	const reviews = useGovernmentIdReviewsQuery()
	if (reviews.isPending)
		return <p className="text-muted-foreground text-sm">Loading review queue…</p>
	if (reviews.isError) {
		return <p className="text-destructive text-sm">Could not load the review queue.</p>
	}
	const items = reviews.data ?? []
	if (items.length === 0) {
		return (
			<p className="text-muted-foreground text-sm">No government IDs are waiting for review.</p>
		)
	}
	return (
		<ul className="space-y-3">
			{items.map(item => (
				<ReviewRow key={`${item.profileKind}-${item.userId}`} item={item} />
			))}
		</ul>
	)
}
