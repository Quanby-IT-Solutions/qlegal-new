"use client"

import * as React from "react"
import type { Route } from "next"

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
	error: string | null
	meetingCreated: boolean
	clientJoinLink: string
	enpJoinLink: string
	signDocumentUrl: string
	signerEmail: string
	projectRef: string
	onUpdate: (m: Partial<MeetingPayload>) => void
	onSubmit: () => void
	onStartAnother: () => void
	onBack: () => void
}

export function StepCreateMeeting({
	meeting,
	isLoading,
	error,
	meetingCreated,
	clientJoinLink,
	enpJoinLink,
	signDocumentUrl,
	signerEmail,
	projectRef,
	onUpdate,
	onSubmit,
	onStartAnother,
	onBack,
}: StepCreateMeetingProps) {
	const [copied, setCopied] = React.useState<"client" | "sign" | null>(null)

	function handleCopy(value: string, kind: "client" | "sign") {
		navigator.clipboard.writeText(value).then(() => {
			setCopied(kind)
			setTimeout(() => setCopied(null), 2000)
		})
	}

	if (meetingCreated) {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader className="text-center">
					<div className="text-primary mx-auto mb-2 text-4xl">✓</div>
					<CardTitle>Meeting Created</CardTitle>
					<CardDescription>
						Project <strong>{projectRef}</strong> is ready. An invite was sent to{" "}
						<strong>{signerEmail || "the signer"}</strong>.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="space-y-1.5">
						<Label className="text-xs">Signer join link (hybrid session lobby)</Label>
						<div className="flex gap-2">
							<Input readOnly value={clientJoinLink} className="text-xs" />
							<Button
								size="sm"
								variant="outline"
								onClick={() => handleCopy(clientJoinLink, "client")}
							>
								{copied === "client" ? "Copied!" : "Copy"}
							</Button>
						</div>
					</div>

					{signDocumentUrl ? (
						<Button
							className="w-full"
							variant="secondary"
							onClick={() => window.open(signDocumentUrl, "_blank", "noopener,noreferrer")}
						>
							Sign document now
						</Button>
					) : null}

					<div className="flex flex-col gap-2 sm:flex-row">
						<Button
							variant="outline"
							className="flex-1"
							onClick={() => {
								window.location.href = enpJoinLink || ("/appointments" as Route)
							}}
						>
							Join session (ENP)
						</Button>
						<Button
							className="flex-1"
							onClick={() => {
								window.location.href = "/appointments" as Route
							}}
						>
							Open appointments
						</Button>
					</div>

					<Button variant="ghost" className="w-full" onClick={onStartAnother}>
						Start another QuickSign
					</Button>

					<Badge variant="secondary" className="w-fit text-xs">
						{meeting.date && meeting.time
							? `Scheduled: ${meeting.date} at ${meeting.time}`
							: "Available now — hybrid session"}
					</Badge>
				</CardContent>
			</Card>
		)
	}

	return (
		<Card className="mx-auto max-w-lg">
			<CardHeader>
				<CardTitle>Create Meeting</CardTitle>
				<CardDescription>
					Schedule a hybrid session for project {projectRef}. The signer ({signerEmail || "—"})
					will receive an email with links to join and sign.
				</CardDescription>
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
						placeholder="Any special instructions for the signer…"
						value={meeting.notes}
						onChange={e => onUpdate({ notes: e.target.value })}
						rows={3}
					/>
				</div>

				<p className="text-muted-foreground text-xs leading-relaxed">
					The signer must already have a client account using the same email you added in the
					previous step. Leave date and time empty to start the session immediately.
				</p>

				{error ? (
					<p className="text-destructive text-sm" role="alert">
						{error}
					</p>
				) : null}

				<div className="flex gap-2">
					<Button variant="outline" onClick={onBack} disabled={isLoading}>
						Back
					</Button>
					<Button className="flex-1" onClick={onSubmit} disabled={isLoading || !signerEmail}>
						{isLoading && <Spinner className="mr-2" />}
						Create Meeting
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}
