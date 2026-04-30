"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Separator } from "@/core/components/ui/separator"
import { Textarea } from "@/core/components/ui/textarea"

import type { DraftNotarialAct } from "../lib/fixtures"

interface DraftActFormProps {
	draft: DraftNotarialAct
	onUpdate: (patch: Partial<DraftNotarialAct>) => void
	onFinalize: () => void
}

export function DraftActForm({ draft, onUpdate, onFinalize }: DraftActFormProps) {
	const [confirming, setConfirming] = React.useState(false)

	const isValid = draft.pageNo.trim() !== "" && draft.bookNo.trim() !== ""

	if (confirming) {
		return (
			<div className="mx-auto max-w-lg space-y-6 py-6">
				<Card>
					<CardHeader>
						<CardTitle className="flex items-center gap-2 text-sm">
							Notarial Act Finalized
							<Badge>Recorded</Badge>
						</CardTitle>
					</CardHeader>
					<CardContent className="space-y-3">
						<div className="grid gap-3 text-sm">
							<div className="flex justify-between">
								<span className="text-muted-foreground">Document</span>
								<span className="text-right font-medium">{draft.documentTitle}</span>
							</div>
							<Separator />
							<div className="flex justify-between">
								<span className="text-muted-foreground">Type</span>
								<span>{draft.notarizationType}</span>
							</div>
							<Separator />
							<div className="flex justify-between">
								<span className="text-muted-foreground">Parties</span>
								<span className="text-right text-xs">{draft.parties}</span>
							</div>
							<Separator />
							<div className="flex justify-between">
								<span className="text-muted-foreground">Page No.</span>
								<span className="font-mono">{draft.pageNo}</span>
							</div>
							<Separator />
							<div className="flex justify-between">
								<span className="text-muted-foreground">Book No.</span>
								<span className="font-mono">{draft.bookNo}</span>
							</div>
							<Separator />
							<div className="flex justify-between">
								<span className="text-muted-foreground">Fee</span>
								<span className="font-medium">₱{Number(draft.fee).toLocaleString()}</span>
							</div>
							{draft.description && (
								<>
									<Separator />
									<div>
										<span className="text-muted-foreground text-xs">Description</span>
										<p className="mt-0.5 text-sm">{draft.description}</p>
									</div>
								</>
							)}
						</div>
					</CardContent>
				</Card>

				<div className="flex justify-center gap-3">
					<Button variant="outline" onClick={() => (window.location.href = "/registry")}>
						View Registry
					</Button>
					<Button variant="secondary" onClick={() => alert("Supreme Court sync not yet implemented")}>
						Sync to SC
					</Button>
				</div>
			</div>
		)
	}

	return (
		<div className="mx-auto max-w-2xl py-6">
			<Card>
				<CardHeader>
					<CardTitle className="text-sm">Draft Notarial Act</CardTitle>
				</CardHeader>
				<CardContent className="space-y-4">
					{/* Pre-filled read-only fields */}
					<div className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-1.5">
							<Label className="text-xs">Document Title</Label>
							<Input value={draft.documentTitle} readOnly className="bg-muted/50" />
						</div>
						<div className="space-y-1.5">
							<Label className="text-xs">Notarization Type</Label>
							<Input value={draft.notarizationType} readOnly className="bg-muted/50" />
						</div>
					</div>

					<div className="space-y-1.5">
						<Label className="text-xs">Parties</Label>
						<Input value={draft.parties} readOnly className="bg-muted/50" />
					</div>

					<Separator />

					{/* Editable fields */}
					<div className="grid gap-4 sm:grid-cols-3">
						<div className="space-y-1.5">
							<Label htmlFor="page-no">Page No.</Label>
							<Input
								id="page-no"
								placeholder="e.g. 42"
								value={draft.pageNo}
								onChange={(e) => onUpdate({ pageNo: e.target.value })}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="book-no">Book No.</Label>
							<Input
								id="book-no"
								placeholder="e.g. VII"
								value={draft.bookNo}
								onChange={(e) => onUpdate({ bookNo: e.target.value })}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="fee">Fee (₱)</Label>
							<Input
								id="fee"
								type="number"
								min={0}
								value={draft.fee}
								onChange={(e) => onUpdate({ fee: e.target.value })}
							/>
						</div>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="act-desc">Description / Remarks</Label>
						<Textarea
							id="act-desc"
							placeholder="Optional notes about this notarial act…"
							value={draft.description}
							onChange={(e) => onUpdate({ description: e.target.value })}
							rows={3}
						/>
					</div>

					<div className="flex justify-end pt-2">
						<Button disabled={!isValid} onClick={() => setConfirming(true)}>
							Finalize Notarial Act
						</Button>
					</div>
				</CardContent>
			</Card>
		</div>
	)
}
