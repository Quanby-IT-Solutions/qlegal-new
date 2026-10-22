"use client"

import * as React from "react"
import { File01Icon, InformationCircleIcon, PlusSignIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/core/components/ui/badge"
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
import { Separator } from "@/core/components/ui/separator"
import { Textarea } from "@/core/components/ui/textarea"
import {
	createPreparedDocxFile,
	detectPlaceholderKeys,
	extractDocxText,
	isValidPlaceholderKey,
	placeholderToken,
} from "@/features/legal-templates/lib/docx-placeholder-editor"

const PLACEHOLDER_TOKEN_PATTERN = /({{\s*[a-zA-Z][a-zA-Z0-9_]*\s*}})/g
const PLACEHOLDER_TOKEN_ONLY_PATTERN = /^{{\s*[a-zA-Z][a-zA-Z0-9_]*\s*}}$/

const QUICK_PLACEHOLDER_KEYS = [
	{ key: "client_name", label: "Buyer name" },
	{ key: "client_email", label: "Buyer email" },
] as const

function previewSegments(line: string) {
	return line
		.split(PLACEHOLDER_TOKEN_PATTERN)
		.filter(Boolean)
		.map((segment, index) =>
			PLACEHOLDER_TOKEN_ONLY_PATTERN.test(segment) ? (
				<mark
					key={`${segment}-${index}`}
					data-placeholder-token=""
					className="bg-primary/15 text-primary rounded px-1 py-0.5 font-mono text-[0.6875rem] font-medium"
				>
					{segment}
				</mark>
			) : (
				<React.Fragment key={`${segment}-${index}`}>{segment}</React.Fragment>
			)
		)
}

function DocumentLivePreview({ text }: { text: string }) {
	const lines = text.split(/\r?\n/)

	return (
		<div className="bg-muted/20 flex h-full min-h-64 flex-col overflow-hidden rounded-lg border">
			<div className="shrink-0 border-b px-4 py-3">
				<p className="text-sm font-medium">Document preview</p>
				<p className="text-muted-foreground text-xs">
					Placeholders appear highlighted before export.
				</p>
			</div>
			<div className="min-h-0 flex-1 overflow-y-auto p-4">
				<div className="bg-background rounded-md border px-5 py-6 shadow-sm">
					{lines.some(line => line.trim()) ? (
						<div className="space-y-3 text-sm leading-7 whitespace-pre-wrap">
							{lines.map((line, index) => (
								<p key={index} className="min-h-5 break-words">
									{line ? previewSegments(line) : "\u00a0"}
								</p>
							))}
						</div>
					) : (
						<p className="text-muted-foreground text-sm">Document text will appear here.</p>
					)}
				</div>
			</div>
		</div>
	)
}

export function DocxPlaceholderPrepDialog({
	open,
	file,
	onPrepared,
	onCancel,
}: {
	open: boolean
	file: File | null
	onPrepared: (file: File) => void
	onCancel: () => void
}): React.JSX.Element {
	const [text, setText] = React.useState("")
	const [placeholderKey, setPlaceholderKey] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)
	const [isPreparing, setIsPreparing] = React.useState(false)
	const [isTextLoaded, setIsTextLoaded] = React.useState(false)
	const textareaRef = React.useRef<HTMLTextAreaElement>(null)
	const textareaSelectionRef = React.useRef<{ start: number; end: number } | null>(null)

	function rememberTextareaSelection(textarea: HTMLTextAreaElement) {
		textareaSelectionRef.current = {
			start: textarea.selectionStart,
			end: textarea.selectionEnd,
		}
	}

	React.useEffect(() => {
		let cancelled = false

		setText("")
		setPlaceholderKey("")
		setError(null)
		setIsTextLoaded(false)
		textareaSelectionRef.current = null

		if (!open || !file) return

		void extractDocxText(file)
			.then(extractedText => {
				if (cancelled) return
				setText(extractedText)
				setIsTextLoaded(true)
			})
			.catch(() => {
				if (cancelled) return
				setError("Unable to read this DOCX file.")
				setIsTextLoaded(true)
			})

		return () => {
			cancelled = true
		}
	}, [file, open])

	function insertPlaceholderKey(rawKey: string) {
		const key = rawKey.trim()
		if (!isValidPlaceholderKey(key)) {
			setError(
				"Use a placeholder key beginning with a letter, followed by letters, numbers, or underscores."
			)
			return
		}

		const token = placeholderToken(key)
		const textarea = textareaRef.current
		const selection = textareaSelectionRef.current
		if (textarea && selection) {
			const start = selection.start
			const end = selection.end
			setText(current => `${current.slice(0, start)}${token}${current.slice(end)}`)
			textareaSelectionRef.current = {
				start: start + token.length,
				end: start + token.length,
			}
			setPlaceholderKey("")
			setError(null)
			queueMicrotask(() => {
				const el = textareaRef.current
				if (!el) return
				const caret = start + token.length
				el.focus()
				el.setSelectionRange(caret, caret)
				textareaSelectionRef.current = { start: caret, end: caret }
			})
			return
		}

		setText(current => (current ? `${current}\n${token}` : token))
		setPlaceholderKey("")
		setError(null)
	}

	function insertPlaceholder() {
		insertPlaceholderKey(placeholderKey)
	}

	async function prepareDocument() {
		if (!file) return
		if (detectPlaceholderKeys(text).length === 0) {
			setError("Add at least one placeholder before preparing the DOCX.")
			return
		}

		setIsPreparing(true)
		setError(null)
		try {
			const preparedFile = await createPreparedDocxFile({ sourceFile: file, text })
			onPrepared(preparedFile)
		} catch (preparationError) {
			setError(
				preparationError instanceof Error
					? preparationError.message
					: "Unable to prepare this DOCX file."
			)
		} finally {
			setIsPreparing(false)
		}
	}

	const detectedKeys = detectPlaceholderKeys(text)
	const canPrepare = isTextLoaded && detectedKeys.length > 0 && !isPreparing

	return (
		<Dialog
			open={open}
			onOpenChange={nextOpen => {
				if (!nextOpen && !isPreparing) onCancel()
			}}
		>
			<DialogContent className="flex max-h-[min(92vh,880px)] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
				<DialogHeader className="shrink-0 space-y-3 border-b px-6 py-5 pr-12 text-left">
					<div className="flex items-start gap-3">
						<div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
							<HugeiconsIcon icon={File01Icon} className="size-5" />
						</div>
						<div className="min-w-0 space-y-1">
							<DialogTitle className="text-lg">Prepare DOCX placeholders</DialogTitle>
							<DialogDescription className="text-sm leading-relaxed">
								Insert merge fields into your template. Buyer details like name can auto-fill when
								they scan the QR — add{" "}
								<span className="font-mono text-xs">{"{{client_name}}"}</span> where the
								buyer&apos;s name should appear.
							</DialogDescription>
						</div>
					</div>
					{file ? (
						<div className="bg-muted/40 flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-xs">
							<span className="text-muted-foreground">Source file</span>
							<span className="font-medium">{file.name}</span>
						</div>
					) : null}
				</DialogHeader>

				<div className="grid min-h-0 flex-1 lg:grid-cols-2 lg:overflow-hidden">
					{/* Left: single scroll stack — no overlapping siblings */}
					<div className="flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain px-6 py-5">
						<div className="bg-muted/30 flex shrink-0 gap-2 rounded-lg border px-3 py-3 text-xs leading-relaxed">
							<HugeiconsIcon
								icon={InformationCircleIcon}
								className="text-muted-foreground mt-0.5 size-4 shrink-0"
							/>
							<p className="text-muted-foreground">
								Click in the document text where a value should go, then insert a placeholder. Each
								key must match a field you configure in the intake workflow.
							</p>
						</div>

						<section className="bg-background flex shrink-0 flex-col gap-2">
							<Label htmlFor="docx-placeholder-text">Document text</Label>
							{/*
							  field-sizing-fixed overrides the shared Textarea `field-sizing-content`,
							  which auto-grew with the letter and painted over the sections below.
							*/}
							<Textarea
								ref={textareaRef}
								id="docx-placeholder-text"
								aria-label="Document text"
								value={text}
								onChange={event => {
									setText(event.target.value)
									rememberTextareaSelection(event.currentTarget)
								}}
								onFocus={event => rememberTextareaSelection(event.currentTarget)}
								onSelect={event => rememberTextareaSelection(event.currentTarget)}
								onBlur={event => rememberTextareaSelection(event.currentTarget)}
								onKeyUp={event => rememberTextareaSelection(event.currentTarget)}
								disabled={!isTextLoaded || isPreparing}
								className="field-sizing-fixed h-44 max-h-44 min-h-44 resize-none overflow-y-auto font-mono text-xs leading-6"
								placeholder={
									isTextLoaded
										? "Edit document text and add placeholders…"
										: "Loading document text…"
								}
							/>
						</section>

						<section className="bg-background flex shrink-0 flex-col gap-3 rounded-lg border p-4">
							<div>
								<p className="text-sm font-semibold">Add placeholder</p>
								<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
									Type a field key or use a quick insert for common buyer fields.
								</p>
							</div>

							<div className="flex flex-col gap-2">
								{QUICK_PLACEHOLDER_KEYS.map(item => (
									<button
										key={item.key}
										type="button"
										className="hover:bg-muted/60 bg-background flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors disabled:pointer-events-none disabled:opacity-50"
										onClick={() => insertPlaceholderKey(item.key)}
										disabled={!isTextLoaded || isPreparing}
									>
										<div className="min-w-0">
											<p className="text-sm font-medium">{item.label}</p>
											<p className="text-muted-foreground mt-0.5 font-mono text-[0.6875rem]">
												{placeholderToken(item.key)}
											</p>
										</div>
										<span className="text-muted-foreground inline-flex shrink-0 items-center gap-1 text-xs font-medium">
											<HugeiconsIcon icon={PlusSignIcon} className="size-3.5" />
											Insert
										</span>
									</button>
								))}
							</div>

							<Separator />

							<div className="flex flex-col gap-2 sm:flex-row sm:items-end">
								<div className="grid min-w-0 flex-1 gap-2">
									<Label htmlFor="docx-placeholder-key">Custom placeholder key</Label>
									<Input
										id="docx-placeholder-key"
										aria-label="Placeholder key"
										value={placeholderKey}
										onChange={event => setPlaceholderKey(event.target.value)}
										onKeyDown={event => {
											if (event.key === "Enter") {
												event.preventDefault()
												insertPlaceholder()
											}
										}}
										disabled={!isTextLoaded || isPreparing}
										placeholder="vehicle_model"
									/>
								</div>
								<Button
									type="button"
									onClick={insertPlaceholder}
									disabled={!isTextLoaded || isPreparing || !placeholderKey.trim()}
									className="w-full shrink-0 sm:w-auto"
								>
									Insert
								</Button>
							</div>
						</section>

						<section className="bg-background flex shrink-0 flex-col gap-2 pb-1">
							<div className="flex items-center justify-between gap-2">
								<Label>Detected placeholders</Label>
								{detectedKeys.length > 0 ? (
									<Badge variant="secondary">{detectedKeys.length} ready</Badge>
								) : null}
							</div>
							{detectedKeys.length > 0 ? (
								<div className="bg-muted/20 flex flex-wrap gap-2 rounded-lg border p-3">
									{detectedKeys.map(key => (
										<Badge key={key} variant="outline" className="font-mono text-[0.6875rem]">
											{placeholderToken(key)}
										</Badge>
									))}
								</div>
							) : (
								<p className="text-muted-foreground rounded-lg border border-dashed px-3 py-4 text-sm">
									No placeholders yet. Insert at least one before continuing.
								</p>
							)}
						</section>

						{error ? (
							<p role="alert" className="text-destructive shrink-0 text-sm">
								{error}
							</p>
						) : null}
					</div>

					<div className="bg-muted/10 flex min-h-64 flex-col border-t px-6 py-5 lg:min-h-0 lg:border-t-0 lg:border-l">
						<DocumentLivePreview text={text} />
					</div>
				</div>

				<DialogFooter className="shrink-0 border-t px-6 py-4 sm:justify-between">
					<p className="text-muted-foreground hidden text-xs sm:block">
						{canPrepare
							? "Your prepared file will be validated when you upload it."
							: "Add placeholders to enable export."}
					</p>
					<div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
						<Button type="button" variant="outline" onClick={onCancel} disabled={isPreparing}>
							Cancel
						</Button>
						<Button type="button" onClick={() => void prepareDocument()} disabled={!canPrepare}>
							{isPreparing ? "Preparing…" : "Use prepared DOCX"}
						</Button>
					</div>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
