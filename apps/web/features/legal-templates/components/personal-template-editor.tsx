"use client"

import * as React from "react"
import {
	ArrowLeft01Icon,
	Delete02Icon,
	Heading01Icon,
	Heading02Icon,
	Heading03Icon,
	ImageAdd01Icon,
	LeftToRightListBulletIcon,
	LeftToRightListNumberIcon,
	MinusSignIcon,
	PrinterIcon,
	RedoIcon,
	TableIcon,
	TextAlignCenterIcon,
	TextAlignJustifyCenterIcon,
	TextAlignLeftIcon,
	TextAlignRightIcon,
	TextBoldIcon,
	TextIndentIcon,
	TextIndentLessIcon,
	TextIndentMoreIcon,
	TextItalicIcon,
	TextStrikethroughIcon,
	TextUnderlineIcon,
	UndoIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import TextAlign from "@tiptap/extension-text-align"
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import { toast } from "sonner"

import { PERSONAL_TEMPLATE_TITLE_MAX } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { cn } from "@/core/lib/utils"
import {
	usePersonalTemplateQuery,
	useUpdatePersonalTemplateMutation,
} from "@/features/legal-templates/api/personal-templates.hooks"
import {
	BORDERLESS_TABLE_CLASS,
	currentMarginLeftPt,
	IMAGE_PLACEMENTS,
	INDENT_STEP_PT,
	ParagraphIndent,
	PersonalTemplateImage,
	personalTemplateTableExtensions,
	selectImageBehindText,
	type ImagePlacement,
} from "@/features/legal-templates/lib/personal-template-extensions"
import {
	personalTemplateDocumentCss,
	printPersonalTemplate,
} from "@/features/legal-templates/lib/personal-template-print"

/** How long typing must pause before the document saves itself. */
const AUTOSAVE_DELAY_MS = 1500

const PAGE_CSS = `${personalTemplateDocumentCss(".personal-template-page .ProseMirror")}
.personal-template-page .ProseMirror { outline: none; min-height: 9in; }
.personal-template-page .ProseMirror [data-placement="behind"],
.personal-template-page .ProseMirror [data-placement="front"] { touch-action: none; }
/* A selected image behind text comes to the top so it can be dragged; it drops back after. */
.personal-template-page .ProseMirror [data-placement="behind"].ProseMirror-selectednode { z-index: 3 !important; }
.personal-template-page .ProseMirror .selectedCell { background: rgb(59 130 246 / 0.12); }
.personal-template-page .ProseMirror .column-resize-handle {
	position: absolute; right: -2px; top: 0; bottom: 0; width: 4px; background: rgb(59 130 246 / 0.5);
	pointer-events: none;
}
.personal-template-page .ProseMirror.resize-cursor { cursor: col-resize; }
.personal-template-page .ProseMirror .tableWrapper { overflow-x: auto; }
.personal-template-page .ProseMirror td, .personal-template-page .ProseMirror th { position: relative; }
.personal-template-page .ProseMirror table.${BORDERLESS_TABLE_CLASS} td,
.personal-template-page .ProseMirror table.${BORDERLESS_TABLE_CLASS} th {
	border: 1px dashed rgb(0 0 0 / 0.15);
}
.personal-template-page .ProseMirror img.ProseMirror-selectednode,
.personal-template-page .ProseMirror [data-resize-container].ProseMirror-selectednode {
	outline: 2px solid rgb(59 130 246 / 0.7);
}
.personal-template-page .ProseMirror [data-resize-handle] { display: none; }
.personal-template-page .ProseMirror .ProseMirror-selectednode [data-resize-handle],
.personal-template-page .ProseMirror [data-resize-state="true"] [data-resize-handle] { display: block; }
.personal-template-page .ProseMirror [data-resize-handle] {
	width: 10px; height: 10px; background: #fff; border: 1.5px solid rgb(59 130 246); border-radius: 2px;
}
`

type SaveState = "saved" | "dirty" | "saving" | "error"

const SAVE_LABELS: Record<SaveState, string> = {
	saved: "All changes saved",
	dirty: "Unsaved changes",
	saving: "Saving…",
	error: "Couldn't save — retrying on next change",
}

/** A personal template open for word-processor editing, saved as you type. */
export function PersonalTemplateEditor({ id, onBack }: { id: string; onBack: () => void }) {
	const templateQuery = usePersonalTemplateQuery(id)

	if (templateQuery.isLoading) {
		return (
			<div className="text-muted-foreground flex min-h-[50vh] items-center justify-center text-sm">
				Opening document…
			</div>
		)
	}
	if (!templateQuery.data) {
		return (
			<div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-sm">
				<p className="text-muted-foreground">This document could not be opened.</p>
				<Button variant="outline" size="sm" onClick={onBack}>
					← Templates
				</Button>
			</div>
		)
	}
	return (
		<PersonalTemplateWorkspace
			id={id}
			initialTitle={templateQuery.data.title}
			initialHtml={templateQuery.data.contentHtml}
			onBack={onBack}
		/>
	)
}

export function PersonalTemplateWorkspace({
	id,
	initialTitle,
	initialHtml,
	onBack,
}: {
	id: string
	initialTitle: string
	initialHtml: string
	onBack: () => void
}) {
	const updateMutation = useUpdatePersonalTemplateMutation()
	const [title, setTitle] = React.useState(initialTitle)
	const [saveState, setSaveState] = React.useState<SaveState>("saved")
	const saveTimer = React.useRef<number | null>(null)
	const savedTitle = React.useRef(initialTitle)

	const editor = useEditor({
		// Rendered on the client only; skipping SSR avoids a hydration mismatch.
		immediatelyRender: false,
		extensions: [
			StarterKit.configure({ heading: { levels: [1, 2, 3, 4] }, link: { openOnClick: false } }),
			TextAlign.configure({ types: ["heading", "paragraph"] }),
			ParagraphIndent,
			...personalTemplateTableExtensions,
			PersonalTemplateImage,
		],
		content: initialHtml,
		editorProps: {
			attributes: { "aria-label": "Document text", "spellcheck": "true" },
		},
		onUpdate: () => {
			setSaveState("dirty")
			scheduleSave()
		},
	})

	const saveNow = React.useCallback(async () => {
		if (!editor) return
		if (saveTimer.current) window.clearTimeout(saveTimer.current)
		saveTimer.current = null
		setSaveState("saving")
		try {
			await updateMutation.mutateAsync({ id, contentHtml: editor.getHTML() })
			setSaveState("saved")
		} catch (error) {
			setSaveState("error")
			toast.error(error instanceof Error ? error.message : "Could not save the document.")
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [editor, id])

	const saveNowRef = React.useRef(saveNow)
	saveNowRef.current = saveNow

	function scheduleSave() {
		if (saveTimer.current) window.clearTimeout(saveTimer.current)
		saveTimer.current = window.setTimeout(() => void saveNowRef.current(), AUTOSAVE_DELAY_MS)
	}

	// Ctrl/Cmd+S saves immediately instead of opening the browser's "Save page" dialog.
	React.useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
				event.preventDefault()
				void saveNowRef.current()
			}
		}
		window.addEventListener("keydown", onKeyDown)
		return () => window.removeEventListener("keydown", onKeyDown)
	}, [])

	// Warn before closing the tab with edits the autosave has not stored yet.
	React.useEffect(() => {
		if (saveState === "saved") return
		const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
		window.addEventListener("beforeunload", onBeforeUnload)
		return () => window.removeEventListener("beforeunload", onBeforeUnload)
	}, [saveState])

	const handleBack = async () => {
		if (saveState === "dirty" || saveState === "error") await saveNow()
		onBack()
	}

	const commitTitle = async () => {
		const next = title.trim()
		if (!next) {
			setTitle(savedTitle.current)
			return
		}
		if (next === savedTitle.current) return
		try {
			await updateMutation.mutateAsync({ id, title: next })
			savedTitle.current = next
		} catch (error) {
			setTitle(savedTitle.current)
			toast.error(error instanceof Error ? error.message : "Could not rename the document.")
		}
	}

	const exportPdf = () => {
		if (!editor) return
		try {
			printPersonalTemplate({ title: title.trim() || "Document", html: editor.getHTML() })
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not open the print preview.")
		}
	}

	return (
		// A fixed-height workspace: only the page scrolls, so the title bar and toolbar stay in
		// view. (`position: sticky` cannot work here — the app's <main> clips overflow-x.)
		<div className="flex h-[calc(100svh-6.5rem)] min-h-[32rem] flex-col gap-3">
			<style>{PAGE_CSS}</style>
			<div className="flex shrink-0 flex-wrap items-center gap-3">
				<Button variant="outline" size="sm" onClick={() => void handleBack()}>
					<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
					Templates
				</Button>
				<span className="bg-primary/10 text-primary rounded-full px-2.5 py-1 text-[0.6875rem] font-medium">
					Personal template
				</span>
				<Input
					value={title}
					onChange={event => setTitle(event.target.value)}
					onBlur={() => void commitTitle()}
					onKeyDown={event => {
						if (event.key === "Enter") event.currentTarget.blur()
						if (event.key === "Escape") {
							setTitle(savedTitle.current)
							event.currentTarget.blur()
						}
					}}
					maxLength={PERSONAL_TEMPLATE_TITLE_MAX}
					aria-label="Document title"
					className="hover:border-input focus-visible:border-input h-8 max-w-sm min-w-40 flex-1 border-transparent font-semibold shadow-none"
				/>
				<div className="flex-1" />
				<span
					className={cn(
						"text-xs",
						saveState === "error" ? "text-destructive" : "text-muted-foreground"
					)}
					aria-live="polite"
				>
					{SAVE_LABELS[saveState]}
				</span>
				<Button
					variant="outline"
					size="sm"
					onClick={() => void saveNow()}
					disabled={saveState === "saved" || saveState === "saving"}
				>
					Save
				</Button>
				<Button size="sm" onClick={exportPdf} disabled={!editor}>
					<HugeiconsIcon icon={PrinterIcon} className="size-4" />
					Export PDF
				</Button>
			</div>

			<div className="bg-card relative z-20 shrink-0 rounded-lg border shadow-xs">
				{editor ? <Toolbar editor={editor} /> : <div className="h-10" />}
			</div>

			<div className="bg-muted/40 min-h-0 flex-1 overflow-auto rounded-lg border px-2 py-6 sm:px-6">
				<div
					className="personal-template-page mx-auto w-full max-w-[8.5in] bg-white px-6 py-8 shadow-sm sm:px-[1in] sm:py-[1in]"
					onMouseDownCapture={event => selectImageBehindText(event.nativeEvent)}
					onClick={() => editor?.chain().focus().run()}
				>
					<EditorContent editor={editor} />
				</div>
			</div>
			<p className="text-muted-foreground shrink-0 text-xs">
				Export PDF opens your browser&apos;s print dialog — choose <strong>Save as PDF</strong> as
				the destination. Click an image behind text to select it (Alt+click if a letter is on top),
				then drag to move it.
			</p>
		</div>
	)
}

type ToolbarButtonProps = {
	icon: IconSvgElement
	label: string
	active?: boolean
	disabled?: boolean
	onClick: () => void
}

function ToolbarButton({ icon, label, active, disabled, onClick }: ToolbarButtonProps) {
	return (
		<button
			type="button"
			title={label}
			aria-label={label}
			aria-pressed={active}
			disabled={disabled}
			// Keep the editor's selection: a mousedown on the button would otherwise blur it.
			onMouseDown={event => event.preventDefault()}
			onClick={onClick}
			className={cn(
				"inline-flex size-8 items-center justify-center rounded-md transition-colors",
				"focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none",
				"disabled:pointer-events-none disabled:opacity-40",
				active ? "bg-primary/15 text-primary" : "text-foreground/80 hover:bg-muted"
			)}
		>
			<HugeiconsIcon icon={icon} className="size-4" />
		</button>
	)
}

function Divider() {
	return <span className="bg-border mx-1 h-5 w-px shrink-0" aria-hidden />
}

function Toolbar({ editor }: { editor: Editor }) {
	const state = useEditorState({
		editor,
		selector: ({ editor: e }) => ({
			bold: e.isActive("bold"),
			italic: e.isActive("italic"),
			underline: e.isActive("underline"),
			strike: e.isActive("strike"),
			h1: e.isActive("heading", { level: 1 }),
			h2: e.isActive("heading", { level: 2 }),
			h3: e.isActive("heading", { level: 3 }),
			bulletList: e.isActive("bulletList"),
			orderedList: e.isActive("orderedList"),
			alignLeft: e.isActive({ textAlign: "left" }),
			alignCenter: e.isActive({ textAlign: "center" }),
			alignRight: e.isActive({ textAlign: "right" }),
			alignJustify: e.isActive({ textAlign: "justify" }),
			inTable: e.isActive("table"),
			imageSelected: e.isActive("image"),
			imagePlacement: (e.getAttributes("image").placement ?? "inline") as ImagePlacement,
			borderless: Boolean(e.getAttributes("table").borderless),
			blockType: e.isActive("heading") ? ("heading" as const) : ("paragraph" as const),
			marginLeftPt: currentMarginLeftPt(
				e.getAttributes(e.isActive("heading") ? "heading" : "paragraph")
			),
			firstLineIndent: Boolean(
				e.getAttributes(e.isActive("heading") ? "heading" : "paragraph").textIndent
			),
			canUndo: e.can().undo(),
			canRedo: e.can().redo(),
		}),
	})
	const chain = () => editor.chain().focus()
	const imageInput = React.useRef<HTMLInputElement>(null)

	const setIndent = (deltaPt: number) => {
		const next = Math.max(0, state.marginLeftPt + deltaPt)
		chain()
			.updateAttributes(state.blockType, { marginLeft: next ? `${next}pt` : null })
			.run()
	}

	const insertImage = (file: File | undefined) => {
		if (!file) return
		if (!file.type.startsWith("image/")) {
			toast.error("Choose an image file.")
			return
		}
		if (file.size > 2 * 1024 * 1024) {
			toast.error("Images must be 2 MB or smaller.")
			return
		}
		const reader = new FileReader()
		reader.onload = () => {
			if (typeof reader.result === "string") {
				chain().setImage({ src: reader.result, alt: file.name }).run()
			}
		}
		reader.readAsDataURL(file)
	}

	return (
		<div className="flex flex-col">
			<div
				className="flex flex-wrap items-center gap-0.5 p-1"
				role="toolbar"
				aria-label="Formatting"
			>
				<ToolbarButton
					icon={UndoIcon}
					label="Undo (Ctrl+Z)"
					disabled={!state.canUndo}
					onClick={() => chain().undo().run()}
				/>
				<ToolbarButton
					icon={RedoIcon}
					label="Redo (Ctrl+Y)"
					disabled={!state.canRedo}
					onClick={() => chain().redo().run()}
				/>
				<Divider />
				<ToolbarButton
					icon={Heading01Icon}
					label="Title"
					active={state.h1}
					onClick={() => chain().toggleHeading({ level: 1 }).run()}
				/>
				<ToolbarButton
					icon={Heading02Icon}
					label="Heading"
					active={state.h2}
					onClick={() => chain().toggleHeading({ level: 2 }).run()}
				/>
				<ToolbarButton
					icon={Heading03Icon}
					label="Subheading"
					active={state.h3}
					onClick={() => chain().toggleHeading({ level: 3 }).run()}
				/>
				<Divider />
				<ToolbarButton
					icon={TextBoldIcon}
					label="Bold (Ctrl+B)"
					active={state.bold}
					onClick={() => chain().toggleBold().run()}
				/>
				<ToolbarButton
					icon={TextItalicIcon}
					label="Italic (Ctrl+I)"
					active={state.italic}
					onClick={() => chain().toggleItalic().run()}
				/>
				<ToolbarButton
					icon={TextUnderlineIcon}
					label="Underline (Ctrl+U)"
					active={state.underline}
					onClick={() => chain().toggleUnderline().run()}
				/>
				<ToolbarButton
					icon={TextStrikethroughIcon}
					label="Strikethrough"
					active={state.strike}
					onClick={() => chain().toggleStrike().run()}
				/>
				<Divider />
				<ToolbarButton
					icon={TextAlignLeftIcon}
					label="Align left"
					active={state.alignLeft}
					onClick={() => chain().setTextAlign("left").run()}
				/>
				<ToolbarButton
					icon={TextAlignCenterIcon}
					label="Center"
					active={state.alignCenter}
					onClick={() => chain().setTextAlign("center").run()}
				/>
				<ToolbarButton
					icon={TextAlignRightIcon}
					label="Align right"
					active={state.alignRight}
					onClick={() => chain().setTextAlign("right").run()}
				/>
				<ToolbarButton
					icon={TextAlignJustifyCenterIcon}
					label="Justify"
					active={state.alignJustify}
					onClick={() => chain().setTextAlign("justify").run()}
				/>
				<Divider />
				<ToolbarButton
					icon={TextIndentLessIcon}
					label="Decrease indent"
					disabled={state.marginLeftPt <= 0}
					onClick={() => setIndent(-INDENT_STEP_PT)}
				/>
				<ToolbarButton
					icon={TextIndentMoreIcon}
					label="Increase indent"
					onClick={() => setIndent(INDENT_STEP_PT)}
				/>
				<ToolbarButton
					icon={TextIndentIcon}
					label="First-line indent"
					active={state.firstLineIndent}
					onClick={() =>
						chain()
							.updateAttributes(state.blockType, {
								textIndent: state.firstLineIndent ? null : `${INDENT_STEP_PT}pt`,
							})
							.run()
					}
				/>
				<Divider />
				<ToolbarButton
					icon={LeftToRightListBulletIcon}
					label="Bulleted list"
					active={state.bulletList}
					onClick={() => chain().toggleBulletList().run()}
				/>
				<ToolbarButton
					icon={LeftToRightListNumberIcon}
					label="Numbered list"
					active={state.orderedList}
					onClick={() => chain().toggleOrderedList().run()}
				/>
				<ToolbarButton
					icon={MinusSignIcon}
					label="Horizontal line"
					onClick={() => chain().setHorizontalRule().run()}
				/>
				<ToolbarButton
					icon={TableIcon}
					label="Insert table"
					disabled={state.inTable}
					onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: false }).run()}
				/>
				<ToolbarButton
					icon={ImageAdd01Icon}
					label="Insert image"
					onClick={() => imageInput.current?.click()}
				/>
				<input
					ref={imageInput}
					type="file"
					accept="image/png,image/jpeg,image/gif,image/webp"
					className="hidden"
					onChange={event => {
						insertImage(event.target.files?.[0])
						event.target.value = ""
					}}
				/>
			</div>
			{state.imageSelected ? (
				<div className="bg-card absolute inset-x-0 top-full mt-1 flex flex-wrap items-center gap-1 rounded-lg border px-2 py-1 text-xs shadow-md">
					<span className="text-muted-foreground mr-1 font-medium">Image:</span>
					{IMAGE_PLACEMENTS.map(option => (
						<button
							key={option.value}
							type="button"
							aria-pressed={state.imagePlacement === option.value}
							onMouseDown={event => event.preventDefault()}
							onClick={() => {
								// Changing attributes drops the node selection; re-select the image after.
								const imagePos = editor.state.selection.from
								chain()
									.updateAttributes("image", {
										placement: option.value,
										// Free-floating images keep their last position; flowing ones drop it.
										...(option.value === "behind" || option.value === "front"
											? {}
											: { offsetX: 0, offsetY: 0 }),
									})
									.setNodeSelection(imagePos)
									.run()
							}}
							className={cn(
								"rounded px-2 py-1",
								state.imagePlacement === option.value
									? "bg-primary/15 text-primary"
									: "hover:bg-muted"
							)}
						>
							{option.label}
						</button>
					))}
					<span className="bg-border mx-1 h-4 w-px" aria-hidden />
					<span className="text-muted-foreground">
						{state.imagePlacement === "behind" || state.imagePlacement === "front"
							? "Drag the image to move it."
							: "Drag a corner to resize."}
					</span>
					<button
						type="button"
						onMouseDown={event => event.preventDefault()}
						onClick={() => chain().deleteSelection().run()}
						className="text-destructive hover:bg-destructive/10 ml-auto inline-flex items-center gap-1 rounded px-2 py-1"
					>
						<HugeiconsIcon icon={Delete02Icon} className="size-3.5" />
						Delete image
					</button>
				</div>
			) : null}
			{state.inTable && !state.imageSelected ? (
				<div className="bg-card absolute inset-x-0 top-full mt-1 flex flex-wrap items-center gap-1 rounded-lg border px-2 py-1 text-xs shadow-md">
					<span className="text-muted-foreground mr-1 font-medium">Table:</span>
					<TableAction label="Row above" onClick={() => chain().addRowBefore().run()} />
					<TableAction label="Row below" onClick={() => chain().addRowAfter().run()} />
					<TableAction label="Column left" onClick={() => chain().addColumnBefore().run()} />
					<TableAction label="Column right" onClick={() => chain().addColumnAfter().run()} />
					<TableAction label="Merge / split" onClick={() => chain().mergeOrSplit().run()} />
					<TableAction
						label={state.borderless ? "Show borders" : "Hide borders"}
						onClick={() =>
							chain().updateAttributes("table", { borderless: !state.borderless }).run()
						}
					/>
					<span className="bg-border mx-1 h-4 w-px" aria-hidden />
					<TableAction label="Delete row" destructive onClick={() => chain().deleteRow().run()} />
					<TableAction
						label="Delete column"
						destructive
						onClick={() => chain().deleteColumn().run()}
					/>
					<button
						type="button"
						onMouseDown={event => event.preventDefault()}
						onClick={() => chain().deleteTable().run()}
						className="text-destructive hover:bg-destructive/10 inline-flex items-center gap-1 rounded px-2 py-1"
					>
						<HugeiconsIcon icon={Delete02Icon} className="size-3.5" />
						Delete table
					</button>
				</div>
			) : null}
		</div>
	)
}

function TableAction({
	label,
	destructive,
	onClick,
}: {
	label: string
	destructive?: boolean
	onClick: () => void
}) {
	return (
		<button
			type="button"
			onMouseDown={event => event.preventDefault()}
			onClick={onClick}
			className={cn(
				"rounded px-2 py-1",
				destructive ? "text-destructive hover:bg-destructive/10" : "hover:bg-muted"
			)}
		>
			{label}
		</button>
	)
}
