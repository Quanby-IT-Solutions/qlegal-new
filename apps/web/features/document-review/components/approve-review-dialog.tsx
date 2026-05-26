"use client"

import * as React from "react"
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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"

import {
	useApproveDocumentReviewRequestMutation,
	type DocumentReviewRequest,
} from "../api/document-review.hooks"
import {
	formatSlotIso,
	NOTARIZATION_TYPE_OPTIONS,
	SESSION_MODE_OPTIONS,
	type WizardNotarizationType,
	type WizardSessionMode,
} from "../lib/constants"

interface ApproveReviewDialogProps {
	request: DocumentReviewRequest | null
	open: boolean
	onOpenChange: (open: boolean) => void
}

function isoToDateTime(iso: string): { date: string; time: string } | null {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return null
	const yyyy = d.getFullYear()
	const mm = String(d.getMonth() + 1).padStart(2, "0")
	const dd = String(d.getDate()).padStart(2, "0")
	const hh = String(d.getHours()).padStart(2, "0")
	const mi = String(d.getMinutes()).padStart(2, "0")
	return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${mi}` }
}

export function ApproveReviewDialog({ request, open, onOpenChange }: ApproveReviewDialogProps) {
	const approve = useApproveDocumentReviewRequestMutation()
	const [date, setDate] = React.useState("")
	const [time, setTime] = React.useState("")
	const [duration, setDuration] = React.useState(60)
	const [notarizationType, setNotarizationType] =
		React.useState<WizardNotarizationType>("acknowledgment")
	const [sessionMode, setSessionMode] = React.useState<WizardSessionMode>("remote")
	const [location, setLocation] = React.useState("")
	const [meetingUrl, setMeetingUrl] = React.useState("")
	const [notes, setNotes] = React.useState("")

	React.useEffect(() => {
		if (!request) return
		// Prefill from request when opening
		if (request.notarizationType) setNotarizationType(request.notarizationType)
		else setNotarizationType("acknowledgment")
		setSessionMode(request.sessionMode)
		setNotes("")
		setLocation("")
		setMeetingUrl("")
		setDuration(60)
		// Default to client's first proposed slot if any
		const first = request.proposedSlots[0]
		if (first) {
			const parts = isoToDateTime(first)
			if (parts) {
				setDate(parts.date)
				setTime(parts.time)
				return
			}
		}
		setDate("")
		setTime("")
	}, [request])

	function pickSlot(iso: string) {
		const parts = isoToDateTime(iso)
		if (!parts) return
		setDate(parts.date)
		setTime(parts.time)
	}

	const canSubmit = Boolean(request) && Boolean(date) && Boolean(time) && duration > 0

	async function submit() {
		if (!request || !canSubmit) return
		const scheduledAt = new Date(`${date}T${time}:00`).toISOString()
		try {
			await approve.mutateAsync({
				id: request.id,
				scheduledAt,
				durationMinutes: duration,
				notarizationType,
				sessionMode,
				location: location.trim() || undefined,
				meetingUrl: meetingUrl.trim() || undefined,
				notes: notes.trim() || undefined,
			})
			toast.success("Request approved — appointment created")
			onOpenChange(false)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Approval failed")
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Approve Review Request</DialogTitle>
					<DialogDescription>
						Approving creates a confirmed appointment with the uploaded documents attached.
					</DialogDescription>
				</DialogHeader>

				{request && (
					<div className="space-y-4">
						{request.proposedSlots.length > 0 && (
							<div className="space-y-1.5">
								<Label className="text-xs">Client&apos;s preferred times</Label>
								<div className="flex flex-wrap gap-1.5">
									{request.proposedSlots.map(slot => (
										<Button
											key={slot}
											type="button"
											size="sm"
											variant="outline"
											onClick={() => pickSlot(slot)}
										>
											{formatSlotIso(slot)}
										</Button>
									))}
								</div>
							</div>
						)}

						<div className="grid gap-3 sm:grid-cols-2">
							<div className="space-y-1.5">
								<Label htmlFor="ap-date">Date</Label>
								<Input
									id="ap-date"
									type="date"
									value={date}
									onChange={e => setDate(e.target.value)}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="ap-time">Time</Label>
								<Input
									id="ap-time"
									type="time"
									value={time}
									onChange={e => setTime(e.target.value)}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="ap-duration">Duration (minutes)</Label>
								<Input
									id="ap-duration"
									type="number"
									min={15}
									max={240}
									value={duration}
									onChange={e => setDuration(Number(e.target.value) || 60)}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="ap-mode">Session Mode</Label>
								<Select
									value={sessionMode}
									onValueChange={v => setSessionMode(v as WizardSessionMode)}
								>
									<SelectTrigger id="ap-mode" className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{SESSION_MODE_OPTIONS.map(m => (
											<SelectItem key={m.value} value={m.value}>
												{m.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
						</div>

						<div className="space-y-1.5">
							<Label htmlFor="ap-type">Notarization Type</Label>
							<Select
								value={notarizationType}
								onValueChange={v => setNotarizationType(v as WizardNotarizationType)}
							>
								<SelectTrigger id="ap-type" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{NOTARIZATION_TYPE_OPTIONS.map(t => (
										<SelectItem key={t.value} value={t.value}>
											{t.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>

						{sessionMode === "in_person" || sessionMode === "hybrid" ? (
							<div className="space-y-1.5">
								<Label htmlFor="ap-location">Location (optional)</Label>
								<Input
									id="ap-location"
									value={location}
									onChange={e => setLocation(e.target.value)}
									placeholder="Office address or meeting place"
								/>
							</div>
						) : null}

						<div className="space-y-1.5">
							<Label htmlFor="ap-notes">Notes for the client (optional)</Label>
							<Textarea
								id="ap-notes"
								value={notes}
								onChange={e => setNotes(e.target.value)}
								rows={2}
							/>
						</div>
					</div>
				)}

				<DialogFooter>
					<Button
						variant="outline"
						onClick={() => onOpenChange(false)}
						disabled={approve.isPending}
					>
						Cancel
					</Button>
					<Button onClick={() => void submit()} disabled={!canSubmit || approve.isPending}>
						{approve.isPending ? "Approving…" : "Approve & Create Appointment"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
