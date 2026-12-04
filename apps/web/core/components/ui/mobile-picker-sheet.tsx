"use client"

import * as React from "react"
import { Cancel01Icon, SearchIcon, Tick02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/core/components/ui/sheet"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { cn } from "@/core/lib/utils"

/**
 * Pages that opt in (the create transaction page) show their searchable dropdowns as a
 * bottom-sheet picker below `md`. Everywhere else keeps the popover.
 */
export const MobilePickerSheetContext = React.createContext(false)

/** True when the surrounding page opted in and the viewport is below `md`. */
export function useMobilePickerSheet(): boolean {
	const enabled = React.useContext(MobilePickerSheetContext)
	const isMobile = useIsMobile()
	return enabled && isMobile
}

export interface MobilePickerOption {
	key: string
	label: React.ReactNode
	/** Plain text the search matches against. */
	text: string
	selected?: boolean
	disabled?: boolean
}

/** Finger travel after which a press on an option is a scroll, not a pick. */
const TAP_SLOP_PX = 10
/** Gap kept above the sheet while the keyboard is up, so the page header still shows. */
const KEYBOARD_TOP_GAP_PX = 56

function subscribeToVisualViewport(onChange: () => void): () => void {
	const viewport = window.visualViewport
	window.addEventListener("resize", onChange)
	viewport?.addEventListener("resize", onChange)
	viewport?.addEventListener("scroll", onChange)
	return () => {
		window.removeEventListener("resize", onChange)
		viewport?.removeEventListener("resize", onChange)
		viewport?.removeEventListener("scroll", onChange)
	}
}

/** `bottom:height` in px for the visible area, or "" when there is no visual viewport. */
function visualViewportSnapshot(): string {
	const viewport = window.visualViewport
	if (!viewport) return ""
	const bottom = Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop))
	const height = Math.round(
		bottom > 0
			? Math.min(window.innerHeight * 0.62, viewport.height - KEYBOARD_TOP_GAP_PX)
			: window.innerHeight * 0.62
	)
	return `${bottom}:${height}`
}

/** Keeps the picker inside the visible viewport, so it sits above the on-screen keyboard. */
function useVisualViewportBox(): React.CSSProperties | undefined {
	const snapshot = React.useSyncExternalStore(
		subscribeToVisualViewport,
		visualViewportSnapshot,
		() => ""
	)
	if (!snapshot) return undefined
	const [bottom, height] = snapshot.split(":").map(Number)
	return { bottom, height }
}

/**
 * Mobile bottom-sheet picker for a searchable dropdown: handle, title, close, search and a
 * list of large rows. The search is not focused on open, so the keyboard stays down until
 * the user taps it. A tap picks on release even while the keyboard is up, because the press
 * does not blur the search; a press that turns into a scroll picks nothing.
 */
export function MobilePickerSheet({
	open,
	onOpenChange,
	title,
	searchPlaceholder,
	emptyText,
	options,
	onSelect,
	listId,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	title: string
	searchPlaceholder: string
	emptyText: string
	options: MobilePickerOption[]
	onSelect: (key: string) => void
	listId?: string
}) {
	const titleRef = React.useRef<HTMLDivElement>(null)
	const box = useVisualViewportBox()
	return (
		<Sheet open={open} onOpenChange={onOpenChange} disablePointerDismissal={false}>
			<SheetContent
				side="bottom"
				showCloseButton={false}
				initialFocus={titleRef}
				overlayClassName="bg-black/38 supports-backdrop-filter:backdrop-blur-none"
				className="bg-card text-card-foreground gap-0 overflow-hidden rounded-t-[20px] border-t-0 p-0 shadow-[0_-8px_28px_rgb(0_0_0/0.25)] data-[side=bottom]:h-[62dvh]"
				style={box}
				data-testid="mobile-picker-sheet"
			>
				<div aria-hidden="true" className="flex h-6 shrink-0 items-center justify-center pt-2">
					<span className="bg-muted-foreground/80 h-1.5 w-10 rounded-full" />
				</div>
				<div className="flex shrink-0 items-center justify-between gap-2 pt-0.5 pr-2 pb-1.5 pl-5">
					{/* Focus lands here on open, not in the search, so the keyboard stays down. */}
					<div ref={titleRef} tabIndex={-1} className="min-w-0 outline-none">
						<SheetTitle className="text-base font-bold">{title}</SheetTitle>
					</div>
					<button
						type="button"
						aria-label="Close"
						onClick={() => onOpenChange(false)}
						className="text-muted-foreground focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-lg outline-none focus-visible:ring-2"
					>
						<HugeiconsIcon icon={Cancel01Icon} className="size-5" aria-hidden />
					</button>
				</div>
				<SheetDescription className="sr-only">
					Search or scroll, then tap an option to choose it.
				</SheetDescription>
				<PickerBody
					title={title}
					searchPlaceholder={searchPlaceholder}
					emptyText={emptyText}
					options={options}
					listId={listId}
					onChoose={key => {
						onSelect(key)
						onOpenChange(false)
					}}
				/>
			</SheetContent>
		</Sheet>
	)
}

/** Mounted only while the sheet is open, so the search starts empty each time. */
function PickerBody({
	title,
	searchPlaceholder,
	emptyText,
	options,
	listId,
	onChoose,
}: {
	title: string
	searchPlaceholder: string
	emptyText: string
	options: MobilePickerOption[]
	listId?: string
	onChoose: (key: string) => void
}) {
	const [query, setQuery] = React.useState("")
	const press = React.useRef<{ pointerId: number; key: string; x: number; y: number } | null>(null)
	const needle = query.trim().toLowerCase()
	const visible = needle
		? options.filter(option => option.text.toLowerCase().includes(needle))
		: options
	const choose = (option: MobilePickerOption) => {
		if (!option.disabled) onChoose(option.key)
	}
	return (
		<>
			<label className="border-border bg-background text-muted-foreground focus-within:border-ring focus-within:ring-ring/50 mx-4 mb-2 flex h-11 shrink-0 items-center gap-2 rounded-[10px] border px-3 focus-within:ring-3">
				<HugeiconsIcon icon={SearchIcon} className="size-[18px] shrink-0" aria-hidden />
				<input
					type="search"
					value={query}
					onChange={event => setQuery(event.target.value)}
					placeholder={searchPlaceholder}
					aria-label={searchPlaceholder}
					aria-controls={listId}
					autoComplete="off"
					enterKeyHint="search"
					className="text-foreground placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent text-base outline-none"
				/>
			</label>
			<div className="relative min-h-0 flex-1">
				<div
					id={listId}
					role="listbox"
					aria-label={title}
					className="h-full overflow-y-auto overscroll-contain px-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
				>
					{visible.length === 0 ? (
						<p className="text-muted-foreground px-3 py-6 text-center text-sm">{emptyText}</p>
					) : (
						visible.map(option => (
							<button
								key={option.key}
								type="button"
								role="option"
								aria-selected={option.selected ? true : false}
								aria-disabled={option.disabled ? true : undefined}
								onPointerDown={event => {
									if (event.button !== 0) return
									// Keep focus (and the keyboard) on the search, so this tap is not spent blurring it.
									event.preventDefault()
									press.current = {
										pointerId: event.pointerId,
										key: option.key,
										x: event.clientX,
										y: event.clientY,
									}
								}}
								onPointerMove={event => {
									const current = press.current
									if (
										current &&
										current.pointerId === event.pointerId &&
										Math.hypot(event.clientX - current.x, event.clientY - current.y) > TAP_SLOP_PX
									)
										press.current = null
								}}
								onPointerCancel={() => {
									press.current = null
								}}
								onPointerUp={event => {
									const current = press.current
									press.current = null
									if (current?.pointerId === event.pointerId && current.key === option.key)
										choose(option)
								}}
								onClick={event => {
									// Pointer taps already picked on release; this is Enter / Space.
									if (event.detail === 0) choose(option)
								}}
								className={cn(
									"focus-visible:ring-ring active:bg-muted flex min-h-12 w-full items-center justify-between gap-2 rounded-[10px] border-t border-[color:color-mix(in_oklab,var(--border)_60%,transparent)] px-3 py-2 text-left text-sm leading-snug outline-none first:border-t-0 focus-visible:ring-2",
									option.selected && "text-primary font-semibold",
									option.disabled && "opacity-50"
								)}
							>
								<span className="min-w-0 flex-1">{option.label}</span>
								{option.selected ? (
									<HugeiconsIcon icon={Tick02Icon} className="size-4 shrink-0" aria-hidden />
								) : null}
							</button>
						))
					)}
				</div>
				<div
					aria-hidden="true"
					className="to-card pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-linear-to-b from-transparent"
				/>
			</div>
		</>
	)
}
