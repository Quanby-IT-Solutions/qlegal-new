"use client"

import * as React from "react"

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
import { Textarea } from "@/core/components/ui/textarea"
import {
	createPreparedDocxFile,
	detectPlaceholderKeys,
	extractDocxText,
	isValidPlaceholderKey,
	placeholderToken,
} from "@/features/legal-templates/lib/docx-placeholder-editor"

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

	function insertPlaceholder() {
		const key = placeholderKey.trim()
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
			return
		}

		setText(current => (current ? `${current}\n${token}` : token))
		setPlaceholderKey("")
		setError(null)
	}

	async function prepareDocument() {
		if (!file) return
		if (detectPlaceholderKeys(text).length === 0) {
			window.alert("Add at least one placeholder before preparing the DOCX.")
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

	return (
		<Dialog
			open={open}
			onOpenChange={nextOpen => {
				if (!nextOpen && !isPreparing) onCancel()
			}}
		>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>Prepare DOCX placeholders</DialogTitle>
					<DialogDescription>
						Review the extracted document text and add placeholders for fields you will configure
						later.
					</DialogDescription>
				</DialogHeader>

				<div className="grid gap-4">
					<div className="grid gap-2">
						<Label htmlFor="docx-placeholder-text">Document text</Label>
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
							disabled={!isTextLoaded || isPreparing}
							className="min-h-56 font-mono text-xs"
							placeholder="Loading document text..."
						/>
					</div>

					<div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
						<div className="grid gap-2">
							<Label htmlFor="docx-placeholder-key">Placeholder key</Label>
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
								placeholder="client_name"
							/>
						</div>
						<Button
							type="button"
							variant="outline"
							onClick={insertPlaceholder}
							disabled={!isTextLoaded || isPreparing}
						>
							Insert placeholder
						</Button>
					</div>

					<div className="grid gap-2">
						<Label>Detected placeholders</Label>
						{detectedKeys.length > 0 ? (
							<ul className="bg-muted/30 grid gap-1 rounded-md border p-3 font-mono text-xs">
								{detectedKeys.map(key => (
									<li key={key}>{placeholderToken(key)}</li>
								))}
							</ul>
						) : (
							<p className="text-muted-foreground text-sm">No placeholders detected.</p>
						)}
					</div>
					{error ? (
						<p role="alert" className="text-destructive text-sm">
							{error}
						</p>
					) : null}
				</div>

				<DialogFooter>
					<Button type="button" variant="outline" onClick={onCancel} disabled={isPreparing}>
						Cancel
					</Button>
					<Button
						type="button"
						onClick={() => void prepareDocument()}
						disabled={!isTextLoaded || isPreparing}
					>
						{isPreparing ? "Preparing..." : "Use prepared DOCX"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
