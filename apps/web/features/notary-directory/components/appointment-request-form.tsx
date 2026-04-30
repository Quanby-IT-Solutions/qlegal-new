"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Separator } from "@/core/components/ui/separator"
import { Textarea } from "@/core/components/ui/textarea"

import type {
	AppointmentRequest,
	AttachedFile,
	NotarizationType,
	NotaryProfile,
	SessionMode,
} from "../lib/fixtures"
import {
	createEmptyRequest,
	MAX_FILE_SIZE_BYTES,
	MAX_FILE_SIZE_MB,
	NOTARIZATION_TYPES,
	SESSION_MODES,
} from "../lib/fixtures"

interface AppointmentRequestFormProps {
	notary: NotaryProfile
	onCancel: () => void
	onSubmitted: () => void
}

function formatBytes(bytes: number) {
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function AppointmentRequestForm({ notary, onCancel, onSubmitted }: AppointmentRequestFormProps) {
	const [form, setForm] = React.useState<AppointmentRequest>(createEmptyRequest)
	const [status, setStatus] = React.useState<"idle" | "submitting" | "submitted">("idle")
	const fileInputRef = React.useRef<HTMLInputElement>(null)

	function patch(updates: Partial<AppointmentRequest>) {
		setForm((prev) => ({ ...prev, ...updates }))
	}

	function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
		const selected = e.target.files
		if (!selected) return

		const newFiles: AttachedFile[] = Array.from(selected).map((file) => ({
			id: crypto.randomUUID(),
			file,
			name: file.name,
			size: file.size,
			error: file.size > MAX_FILE_SIZE_BYTES ? `Exceeds ${MAX_FILE_SIZE_MB}MB limit` : null,
		}))

		patch({ files: [...form.files, ...newFiles] })
		if (fileInputRef.current) fileInputRef.current.value = ""
	}

	function removeFile(id: string) {
		patch({ files: form.files.filter((f) => f.id !== id) })
	}

	const hasErrors = form.files.some((f) => f.error)
	const isValid =
		form.notarizationType !== "" &&
		form.mode !== "" &&
		form.date !== "" &&
		form.time !== "" &&
		!hasErrors

	function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!isValid) return
		setStatus("submitting")
		setTimeout(() => {
			setStatus("submitted")
		}, 1200)
	}

	if (status === "submitted") {
		return (
			<Card>
				<CardContent className="py-10 text-center">
					<div className="text-primary mb-2 text-3xl">✓</div>
					<h3 className="text-lg font-semibold">Request Submitted</h3>
					<p className="text-muted-foreground mt-1 text-sm">
						Your appointment request has been sent to{" "}
						<strong>
							{notary.firstName} {notary.lastName}
						</strong>
						. You will be notified once confirmed.
					</p>
					<Button className="mt-4" onClick={onSubmitted}>
						Done
					</Button>
				</CardContent>
			</Card>
		)
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-sm">
					Request Appointment — {notary.firstName} {notary.lastName}
				</CardTitle>
			</CardHeader>
			<CardContent>
				<form onSubmit={handleSubmit} className="space-y-4">
					<div className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-1.5">
							<Label htmlFor="req-type">Notarization Type</Label>
							<Select
								value={form.notarizationType || undefined}
								onValueChange={(v) => {
									if (v) patch({ notarizationType: v as NotarizationType })
								}}
							>
								<SelectTrigger id="req-type" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{NOTARIZATION_TYPES.map((t) => (
										<SelectItem key={t.value} value={t.value}>
											{t.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="req-mode">Session Mode</Label>
							<Select
								value={form.mode || undefined}
								onValueChange={(v) => {
									if (v) patch({ mode: v as SessionMode })
								}}
							>
								<SelectTrigger id="req-mode" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{SESSION_MODES.filter((m) => notary.availableModes.includes(m.value)).map(
										(m) => (
											<SelectItem key={m.value} value={m.value}>
												{m.label}
											</SelectItem>
										)
									)}
								</SelectContent>
							</Select>
						</div>
					</div>

					<div className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-1.5">
							<Label htmlFor="req-date">Preferred Date</Label>
							<Input
								id="req-date"
								type="date"
								value={form.date}
								onChange={(e) => patch({ date: e.target.value })}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="req-time">Preferred Time</Label>
							<Input
								id="req-time"
								type="time"
								value={form.time}
								onChange={(e) => patch({ time: e.target.value })}
							/>
						</div>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="req-purpose">Purpose / Notes</Label>
						<Textarea
							id="req-purpose"
							placeholder="Briefly describe the documents or purpose of this notarization…"
							value={form.purposeNote}
							onChange={(e) => patch({ purposeNote: e.target.value })}
							rows={3}
						/>
					</div>

					<Separator />

					{/* File upload */}
					<div className="space-y-2">
						<Label>Attach Documents</Label>
						<p className="text-muted-foreground text-xs">
							Upload supporting documents (max {MAX_FILE_SIZE_MB}MB each). Accepted formats: PDF, DOCX,
							JPG, PNG.
						</p>
						<Input
							ref={fileInputRef}
							type="file"
							multiple
							accept=".pdf,.docx,.doc,.jpg,.jpeg,.png"
							onChange={handleFileChange}
							className="cursor-pointer"
						/>
						{form.files.length > 0 && (
							<ul className="space-y-1.5 pt-1">
								{form.files.map((f) => (
									<li
										key={f.id}
										className="bg-muted/50 flex items-center justify-between gap-2 rounded-md px-3 py-2 text-xs"
									>
										<div className="min-w-0 flex-1">
											<span className="block truncate font-medium">{f.name}</span>
											<span className="text-muted-foreground">{formatBytes(f.size)}</span>
											{f.error && (
												<Badge variant="destructive" className="ml-2 text-[10px]">
													{f.error}
												</Badge>
											)}
										</div>
										<Button
											type="button"
											variant="ghost"
											size="xs"
											onClick={() => removeFile(f.id)}
											aria-label={`Remove ${f.name}`}
										>
											Remove
										</Button>
									</li>
								))}
							</ul>
						)}
					</div>

					<div className="flex justify-end gap-2 pt-2">
						<Button type="button" variant="outline" onClick={onCancel}>
							Cancel
						</Button>
						<Button type="submit" disabled={!isValid || status === "submitting"}>
							{status === "submitting" ? "Submitting…" : "Submit Request"}
						</Button>
					</div>
				</form>
			</CardContent>
		</Card>
	)
}
