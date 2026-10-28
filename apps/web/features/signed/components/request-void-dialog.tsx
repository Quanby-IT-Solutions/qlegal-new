"use client"

import * as React from "react"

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
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"

import { validateVoidRequestAttachment } from "../api/void-request-attachment"

interface RequestVoidDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	documentTitle: string
	enpName: string
	isSubmitting?: boolean
	onSubmit: (reason: string, file: File | null) => void
}

export function RequestVoidDialog({
	open,
	onOpenChange,
	documentTitle,
	enpName,
	isSubmitting = false,
	onSubmit,
}: RequestVoidDialogProps) {
	const [reason, setReason] = React.useState("")
	const [file, setFile] = React.useState<File | null>(null)
	const [fileError, setFileError] = React.useState<string | null>(null)
	const fileInputRef = React.useRef<HTMLInputElement>(null)

	function clearFile() {
		setFile(null)
		setFileError(null)
		if (fileInputRef.current) fileInputRef.current.value = ""
	}

	function reset() {
		setReason("")
		clearFile()
	}

	function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
		const next = event.target.files?.[0] ?? null
		if (!next) {
			clearFile()
			return
		}
		const error = validateVoidRequestAttachment(next)
		if (error) {
			setFile(null)
			setFileError(error)
			event.target.value = ""
			return
		}
		setFile(next)
		setFileError(null)
	}

	const trimmed = reason.trim()
	const canSubmit = trimmed.length > 0 && !isSubmitting

	return (
		<AlertDialog
			open={open}
			onOpenChange={next => {
				if (!next) reset()
				onOpenChange(next)
			}}
		>
			<AlertDialogContent size="sm">
				<AlertDialogHeader>
					<AlertDialogTitle>Request void?</AlertDialogTitle>
					<AlertDialogDescription>
						Ask {enpName} to mark{" "}
						<strong className="text-foreground">{documentTitle || "this document"}</strong> as void
						in the notarial registry. Provide a reason for your request.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<div className="space-y-2">
					<Label htmlFor="void-request-reason">Reason</Label>
					<Textarea
						id="void-request-reason"
						value={reason}
						onChange={e => setReason(e.target.value)}
						placeholder="Explain why this notarized document should be voided…"
						rows={4}
						maxLength={2000}
						disabled={isSubmitting}
					/>
					<p className="text-muted-foreground text-right text-[0.6875rem]">{trimmed.length}/2000</p>
				</div>
				<div className="space-y-2">
					<Label htmlFor="void-request-attachment">Supporting document (PDF, optional)</Label>
					{file ? (
						<div className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
							<span className="truncate" title={file.name}>
								{file.name}
							</span>
							<Button
								type="button"
								variant="ghost"
								size="sm"
								onClick={clearFile}
								disabled={isSubmitting}
							>
								Remove
							</Button>
						</div>
					) : (
						<Input
							ref={fileInputRef}
							id="void-request-attachment"
							type="file"
							accept="application/pdf,.pdf"
							onChange={handleFileChange}
							disabled={isSubmitting}
						/>
					)}
					{fileError ? (
						<p className="text-destructive text-xs" role="alert">
							{fileError}
						</p>
					) : (
						<p className="text-muted-foreground text-[0.6875rem]">PDF only, up to 10MB.</p>
					)}
				</div>
				<AlertDialogFooter>
					<AlertDialogCancel disabled={isSubmitting}>Cancel</AlertDialogCancel>
					<AlertDialogAction
						variant="destructive"
						disabled={!canSubmit}
						onClick={event => {
							event.preventDefault()
							if (!canSubmit) return
							onSubmit(trimmed, file)
						}}
					>
						{isSubmitting ? "Sending…" : "Send void request"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
