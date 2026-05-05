"use client"

import * as React from "react"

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
import { Spinner } from "@/core/components/ui/spinner"
import { Textarea } from "@/core/components/ui/textarea"

import type { MeetingPayload } from "../lib/fixtures"

interface StepCreateMeetingProps {
	meeting: MeetingPayload
	isLoading: boolean
	meetingCreated: boolean
	clientJoinLink: string
	projectRef: string
	onUpdate: (m: Partial<MeetingPayload>) => void
	onSubmit: () => void
	onStartAnother: () => void
	onBack: () => void
}

export function StepCreateMeeting({
	meeting,
	isLoading,
	meetingCreated,
	clientJoinLink,
	projectRef,
	onUpdate,
	onSubmit,
	onStartAnother,
	onBack,
}: StepCreateMeetingProps) {
	const [copied, setCopied] = React.useState(false)

	function handleCopyLink() {
		navigator.clipboard.writeText(clientJoinLink).then(() => {
			setCopied(true)
			setTimeout(() => setCopied(false), 2000)
		})
	}

	if (meetingCreated) {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader className="text-center">
					<div className="text-primary mx-auto mb-2 text-4xl">✓</div>
					<CardTitle>Meeting Created</CardTitle>
					<CardDescription>
						Project <strong>{projectRef}</strong> is ready for notarization.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="space-y-1.5">
						<Label className="text-xs">Client Join Link</Label>
						<div className="flex gap-2">
							<Input readOnly value={clientJoinLink} className="text-xs" />
							<Button size="sm" variant="outline" onClick={handleCopyLink}>
								{copied ? "Copied!" : "Copy"}
							</Button>
						</div>
					</div>

					<div className="flex flex-col gap-2 sm:flex-row">
						<Button
							variant="outline"
							className="flex-1"
							onClick={() => (window.location.href = "/appointments")}
						>
							Open Appointments
						</Button>
						<Button className="flex-1" onClick={onStartAnother}>
							Start Another
						</Button>
					</div>

					<Badge variant="secondary" className="w-fit text-xs">
						{meeting.date && meeting.time
							? `Scheduled: ${meeting.date} at ${meeting.time}`
							: "No schedule set — available anytime"}
					</Badge>
				</CardContent>
			</Card>
		)
	}

	return (
		<Card className="mx-auto max-w-lg">
			<CardHeader>
				<CardTitle>Create Meeting</CardTitle>
				<CardDescription>Optionally set a date/time, then finalize.</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="grid grid-cols-2 gap-3">
					<div className="space-y-1.5">
						<Label htmlFor="qs-meeting-date">Date (optional)</Label>
						<Input
							id="qs-meeting-date"
							type="date"
							value={meeting.date}
							onChange={e => onUpdate({ date: e.target.value })}
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="qs-meeting-time">Time (optional)</Label>
						<Input
							id="qs-meeting-time"
							type="time"
							value={meeting.time}
							onChange={e => onUpdate({ time: e.target.value })}
						/>
					</div>
				</div>

				<div className="space-y-1.5">
					<Label htmlFor="qs-meeting-notes">Notes (optional)</Label>
					<Textarea
						id="qs-meeting-notes"
						placeholder="Any special instructions..."
						value={meeting.notes}
						onChange={e => onUpdate({ notes: e.target.value })}
						rows={3}
					/>
				</div>

				<div className="flex gap-2">
					<Button variant="outline" onClick={onBack} disabled={isLoading}>
						Back
					</Button>
					<Button className="flex-1" onClick={onSubmit} disabled={isLoading}>
						{isLoading && <Spinner className="mr-2" />}
						Create Meeting
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}
