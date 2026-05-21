"use client"

import * as React from "react"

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
import { Spinner } from "@/core/components/ui/spinner"

import type { QuicksignErrorCode } from "@repo/contracts"

import {
	NOTARIZATION_TYPE_OPTIONS,
	type NotarizationType,
	type UploadPayload,
} from "../lib/fixtures"

const MAX_FILE_SIZE_MB = 20

interface StepUploadProps {
	upload: UploadPayload
	isLoading: boolean
	error: string | null
	errorCode: QuicksignErrorCode | null
	canRetryWithoutReupload: boolean
	onUpdate: (u: Partial<UploadPayload>) => void
	onSubmit: () => void
	onRetry: () => void
	onRecreate: () => void
}

export function StepUpload({
	upload,
	isLoading,
	error,
	errorCode,
	canRetryWithoutReupload,
	onUpdate,
	onSubmit,
	onRetry,
	onRecreate,
}: StepUploadProps) {
	const [fileError, setFileError] = React.useState<string | null>(null)

	function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
		const file = e.target.files?.[0]
		setFileError(null)
		if (!file) return
		if (file.type !== "application/pdf") {
			setFileError("Only PDF files are allowed.")
			return
		}
		if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
			setFileError(`File must be ${MAX_FILE_SIZE_MB}MB or smaller.`)
			return
		}
		onUpdate({
			file,
			fileName: upload.fileName || file.name.replace(/\.pdf$/i, ""),
		})
	}

	const canSubmit =
		upload.file !== null && upload.fileName.trim().length > 0 && !fileError && !isLoading

	return (
		<Card className="mx-auto max-w-lg">
			<CardHeader>
				<CardTitle>Upload Document</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="space-y-1.5">
					<Label htmlFor="qs-file">PDF File (max {MAX_FILE_SIZE_MB}MB)</Label>
					<Input
						id="qs-file"
						type="file"
						accept=".pdf,application/pdf"
						onChange={handleFileChange}
					/>
					{upload.file && (
						<p className="text-muted-foreground text-xs">
							Selected: {upload.file.name} ({(upload.file.size / 1024 / 1024).toFixed(1)}MB)
						</p>
					)}
					{fileError && <p className="text-destructive text-xs">{fileError}</p>}
				</div>

				<div className="space-y-1.5">
					<Label htmlFor="qs-docname">Document Name</Label>
					<Input
						id="qs-docname"
						placeholder="e.g. Deed of Sale"
						value={upload.fileName}
						onChange={(e) => onUpdate({ fileName: e.target.value })}
					/>
				</div>

				<div className="space-y-1.5">
					<Label htmlFor="qs-type">Notarization Type</Label>
					<Select
						value={upload.notarizationType}
						onValueChange={(v) => onUpdate({ notarizationType: v as NotarizationType })}
					>
						<SelectTrigger id="qs-type">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{NOTARIZATION_TYPE_OPTIONS.map((o) => (
								<SelectItem key={o.value} value={o.value}>
									{o.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>

				{error && (
					<div className="bg-destructive/10 text-destructive rounded-md p-3 text-sm">
						<p>{error}</p>
						<div className="mt-2 flex gap-2">
							{(errorCode === "DC_PROJECT_CREATE_FAILED" || canRetryWithoutReupload) && (
								<Button size="sm" variant="outline" onClick={onRetry} disabled={isLoading}>
									Retry (keep file)
								</Button>
							)}
							{errorCode === "DC_PROJECT_EXPIRED" && (
								<Button size="sm" variant="outline" onClick={onRecreate} disabled={isLoading}>
									Recreate Project
								</Button>
							)}
						</div>
					</div>
				)}

				<Button className="w-full" disabled={!canSubmit} onClick={onSubmit}>
					{isLoading && <Spinner className="mr-2" />}
					Create Project
				</Button>
			</CardContent>
		</Card>
	)
}
