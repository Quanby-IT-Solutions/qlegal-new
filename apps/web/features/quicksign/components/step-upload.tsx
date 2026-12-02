"use client"

import * as React from "react"

import { PRESIGNED_PDF_NOTICE, type QuicksignErrorCode } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Progress } from "@/core/components/ui/progress"
import { Spinner } from "@/core/components/ui/spinner"
import {
	ensureMeetingDocumentPdf,
	MEETING_DOCUMENT_ACCEPT,
	MEETING_DOCUMENT_HINT,
	validateMeetingDocumentSourceFile,
} from "@/features/appointments/lib/convert-file-to-pdf"
import { isPdfByContent, pdfFileHasPriorSignature } from "@/features/appointments/lib/presigned-pdf"
import { validateMeetingDocumentFile } from "@/features/appointments/lib/upload-appointment-file"

import type { UploadPayload } from "../lib/fixtures"

const MAX_FILE_SIZE_MB = 20

function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function needsClientPdfConversion(file: File): boolean {
	const mime = file.type.toLowerCase()
	if (mime === "application/pdf" || /\.pdf$/i.test(file.name)) return false
	return true
}

interface StepUploadProps {
	upload: UploadPayload
	savedDocumentName: string | null
	hasCreatedProject: boolean
	isLoading: boolean
	error: string | null
	errorCode: QuicksignErrorCode | null
	canRetryWithoutReupload: boolean
	onUpdate: (u: Partial<UploadPayload>) => void
	onRetry: () => void
	onRecreate: () => void
}

export function StepUpload({
	upload,
	savedDocumentName,
	hasCreatedProject,
	isLoading,
	error,
	errorCode,
	canRetryWithoutReupload,
	onUpdate,
	onRetry,
	onRecreate,
}: StepUploadProps) {
	const inputRef = React.useRef<HTMLInputElement | null>(null)
	const [fileError, setFileError] = React.useState<string | null>(null)
	const [isDraggingOver, setIsDraggingOver] = React.useState(false)
	const [isConverting, setIsConverting] = React.useState(false)
	const [convertedFrom, setConvertedFrom] = React.useState<string | null>(null)
	const [hasPriorSignature, setHasPriorSignature] = React.useState(false)
	const convertGenRef = React.useRef(0)

	async function applyFiles(fileList: FileList | null) {
		const gen = ++convertGenRef.current
		setFileError(null)
		setConvertedFrom(null)
		setHasPriorSignature(false)
		if (!fileList || fileList.length === 0) return
		if (fileList.length > 1) {
			setFileError("QuickSign supports one document at a time.")
			if (inputRef.current) inputRef.current.value = ""
			return
		}
		if (upload.file || hasCreatedProject) {
			setFileError("Remove the current document before choosing another.")
			if (inputRef.current) inputRef.current.value = ""
			return
		}
		const file = fileList[0]
		if (!file) return

		const sourceErr = validateMeetingDocumentSourceFile(file)
		if (sourceErr) {
			setFileError(sourceErr)
			if (inputRef.current) inputRef.current.value = ""
			return
		}
		if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
			setFileError(`File must be ${MAX_FILE_SIZE_MB}MB or smaller.`)
			if (inputRef.current) inputRef.current.value = ""
			return
		}

		const converting = needsClientPdfConversion(file) && !(await isPdfByContent(file))
		if (gen !== convertGenRef.current) return
		setIsConverting(converting)
		try {
			const pdf = await ensureMeetingDocumentPdf(file)
			const priorSignature = !converting && (await pdfFileHasPriorSignature(pdf))
			if (gen !== convertGenRef.current) return
			const err = validateMeetingDocumentFile(pdf)
			if (err) {
				setFileError(err)
				if (inputRef.current) inputRef.current.value = ""
				return
			}
			onUpdate({
				file: pdf,
				fileName: pdf.name.replace(/\.pdf$/i, ""),
			})
			setHasPriorSignature(priorSignature)
			if (converting) setConvertedFrom(file.name)
		} catch (e) {
			if (gen !== convertGenRef.current) return
			setFileError(e instanceof Error ? e.message : "Could not convert file to PDF.")
		} finally {
			if (gen === convertGenRef.current) setIsConverting(false)
			if (inputRef.current) inputRef.current.value = ""
		}
	}

	function removeFile() {
		if (hasCreatedProject) return
		convertGenRef.current += 1
		onUpdate({
			file: null,
			fileName: "",
		})
		setFileError(null)
		setConvertedFrom(null)
		setHasPriorSignature(false)
		setIsConverting(false)
		if (inputRef.current) inputRef.current.value = ""
	}

	const attachedFileName = upload.file?.name ?? savedDocumentName
	const attachedFileSize = upload.file ? formatBytes(upload.file.size) : "Saved to QuickSign"
	const pickDisabled = isLoading || isConverting || Boolean(upload.file) || hasCreatedProject

	return (
		<Card className="mx-auto w-full max-w-lg">
			<CardHeader>
				<CardTitle>Upload Document</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				<div
					onDragOver={e => {
						e.preventDefault()
						setIsDraggingOver(true)
					}}
					onDragLeave={() => setIsDraggingOver(false)}
					onDrop={e => {
						e.preventDefault()
						setIsDraggingOver(false)
						void applyFiles(e.dataTransfer.files)
					}}
					className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-10 text-center transition-colors ${
						isDraggingOver ? "border-primary bg-primary/5" : "border-border"
					}`}
				>
					{isConverting ? (
						<>
							<Spinner className="mb-2 size-5" />
							<p className="text-sm font-medium">Converting to PDF…</p>
							<p className="text-muted-foreground mt-1 text-xs">
								This runs on your device before upload.
							</p>
						</>
					) : (
						<>
							<p className="text-muted-foreground mb-1 text-sm">
								Drag and drop your document here, or
							</p>
							<Button
								type="button"
								variant="outline"
								size="sm"
								onClick={() => inputRef.current?.click()}
								disabled={pickDisabled}
							>
								Select file
							</Button>
							<p className="text-muted-foreground mt-2 text-xs">{MEETING_DOCUMENT_HINT}</p>
						</>
					)}
					<input
						ref={inputRef}
						type="file"
						accept={MEETING_DOCUMENT_ACCEPT}
						className="hidden"
						onChange={e => void applyFiles(e.target.files)}
					/>
				</div>

				{fileError ? (
					<p className="text-destructive text-sm" role="alert">
						{fileError}
					</p>
				) : null}

				{hasPriorSignature && upload.file ? (
					<p className="text-muted-foreground text-xs" role="status">
						{PRESIGNED_PDF_NOTICE}
					</p>
				) : null}

				{convertedFrom && upload.file ? (
					<p className="text-muted-foreground text-xs">
						Converted from {convertedFrom} on your device.
					</p>
				) : null}

				{isLoading && upload.file ? (
					<Card className="space-y-2 p-3">
						<p className="truncate text-xs font-medium">Creating QuickSign project…</p>
						<Progress value={65} />
					</Card>
				) : null}

				{attachedFileName ? (
					<div className="space-y-2">
						<p className="text-muted-foreground text-xs">Attached document</p>
						<Card className="flex items-center justify-between gap-3 p-3 text-sm">
							<div className="min-w-0 flex-1">
								<p className="truncate font-medium">{attachedFileName}</p>
								<p className="text-muted-foreground text-xs">{attachedFileSize}</p>
							</div>
							{hasCreatedProject ? (
								<p className="text-muted-foreground text-xs">Project created</p>
							) : (
								<Button
									type="button"
									variant="ghost"
									size="sm"
									onClick={removeFile}
									disabled={isLoading || isConverting}
								>
									Remove
								</Button>
							)}
						</Card>
					</div>
				) : null}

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

				{isLoading ? (
					<p className="text-muted-foreground flex items-center text-xs">
						<Spinner className="mr-2" />
						Creating project…
					</p>
				) : null}
			</CardContent>
		</Card>
	)
}
