"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	ArrowLeft01Icon,
	InformationCircleIcon,
	MoreVerticalIcon,
	SquareLock02Icon,
	Tick02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@/core/components/ui/sheet"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import { ENP_QUOTE_FOOTER_BUTTON } from "@/features/document-review/components/mobile/enp-quote-sent-mobile"

import type { IenDocumentStep } from "../../lib/ien-enp-signing-steps"
import type { IenMobileFooter, IenMobileFooterActionKey } from "../../lib/ien-session-mobile-footer"

/**
 * Mobile (< md) /ien-session page header: Back, title, an info control with the page subtitle,
 * and a ⋯ overflow holding the session's cancel (and reschedule) actions.
 */
export function IenSessionMobileHeader({
	title,
	description,
	onBack,
	options,
}: {
	title: string
	description: string
	onBack: () => void
	/** The existing cancel actions (same logic and dialogs as desktop). */
	options: React.ReactNode
}) {
	const [optionsOpen, setOptionsOpen] = React.useState(false)
	return (
		<div
			data-testid="ien-session-mobile-header"
			className="-mx-1 flex items-center gap-1 border-b pb-2"
		>
			<Button
				type="button"
				variant="ghost"
				size="icon"
				className="size-10 shrink-0"
				aria-label="Back"
				onClick={onBack}
			>
				<HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} className="size-5" />
			</Button>
			<h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight">{title}</h1>
			<Popover>
				<PopoverTrigger
					render={
						<Button
							type="button"
							variant="ghost"
							size="icon"
							className="size-10 shrink-0"
							aria-label="About this page"
						/>
					}
				>
					<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} className="size-5" />
				</PopoverTrigger>
				<PopoverContent align="end" className="w-64 text-xs leading-relaxed">
					{description}
				</PopoverContent>
			</Popover>
			<Button
				type="button"
				variant="ghost"
				size="icon"
				className="size-10 shrink-0"
				aria-label="More actions"
				aria-haspopup="dialog"
				aria-expanded={optionsOpen}
				onClick={() => setOptionsOpen(true)}
			>
				<HugeiconsIcon icon={MoreVerticalIcon} strokeWidth={2} className="size-5" />
			</Button>
			<Sheet open={optionsOpen} onOpenChange={setOptionsOpen} disablePointerDismissal={false}>
				<SheetContent
					side="bottom"
					className="rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))]"
				>
					<SheetHeader className="border-b px-4 pt-4 pb-3">
						<SheetTitle className="pr-10 text-base font-semibold">Session options</SheetTitle>
						<SheetDescription className="sr-only">Actions for this IEN session.</SheetDescription>
					</SheetHeader>
					<div data-testid="ien-session-mobile-options" className="px-4 pb-2">
						{options}
					</div>
				</SheetContent>
			</Sheet>
		</div>
	)
}

/**
 * Mobile compact document progress: "Step N of 4 · Label" over a thin segmented bar. Tapping it
 * opens a sheet listing every step with its real status hint; locked steps are not tappable.
 */
export function IenSessionMobileStepProgress({
	steps,
	activeIndex,
	onSelectStage,
}: {
	steps: IenDocumentStep[]
	activeIndex: number
	onSelectStage: (stage: IenDocumentStep["key"]) => void
}) {
	const [open, setOpen] = React.useState(false)
	const active = steps[activeIndex]
	return (
		<>
			<button
				type="button"
				data-testid="ien-mobile-step-progress"
				aria-haspopup="dialog"
				aria-expanded={open}
				className="w-full space-y-2 text-left"
				onClick={() => setOpen(true)}
			>
				<span className="flex items-center justify-between gap-2">
					<span className="text-primary text-sm font-semibold">
						Step {activeIndex + 1} of {steps.length}
						{active ? ` · ${active.label}` : ""}
					</span>
					<HugeiconsIcon
						icon={ArrowDown01Icon}
						strokeWidth={2}
						className="text-muted-foreground size-4 shrink-0"
					/>
				</span>
				<span aria-hidden className="grid grid-cols-4 gap-1">
					{steps.map((step, index) => (
						<span
							key={step.key}
							className={cn(
								"h-1 rounded-full",
								index === activeIndex
									? "bg-primary/70 ring-primary/20 ring-2"
									: step.state === "done"
										? "bg-primary"
										: "bg-muted"
							)}
						/>
					))}
				</span>
			</button>
			<Sheet open={open} onOpenChange={setOpen} disablePointerDismissal={false}>
				<SheetContent
					side="bottom"
					className="rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))]"
				>
					<SheetHeader className="px-4 pt-4 pb-1">
						<SheetTitle className="pr-10 text-lg font-semibold">Session steps</SheetTitle>
						<SheetDescription className="sr-only">
							Every step of this document. Locked steps open after the earlier steps.
						</SheetDescription>
					</SheetHeader>
					<ol className="space-y-2 px-4 pb-2" aria-label="Session steps">
						{steps.map((step, index) => {
							const locked = step.state === "locked"
							const isActive = index === activeIndex
							return (
								<li key={step.key}>
									<button
										type="button"
										disabled={locked}
										aria-current={isActive ? "step" : undefined}
										className={cn(
											"flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left disabled:opacity-60",
											isActive && "border-primary/50 bg-primary/5 ring-primary/15 ring-2"
										)}
										onClick={() => {
											onSelectStage(step.key)
											setOpen(false)
										}}
									>
										<span
											className={cn(
												"flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
												step.state === "done" || isActive
													? "bg-primary text-primary-foreground"
													: "bg-muted text-muted-foreground"
											)}
										>
											{step.state === "done" && !isActive ? (
												<HugeiconsIcon icon={Tick02Icon} strokeWidth={2.5} className="size-4" />
											) : (
												index + 1
											)}
										</span>
										<span className="min-w-0 flex-1">
											<span className="block text-sm font-semibold">{step.label}</span>
											<span className="text-muted-foreground block text-xs">{step.hint}</span>
										</span>
										{locked ? (
											<HugeiconsIcon
												icon={SquareLock02Icon}
												strokeWidth={2}
												aria-label="Locked"
												className="text-muted-foreground size-4 shrink-0"
											/>
										) : null}
									</button>
								</li>
							)
						})}
					</ol>
				</SheetContent>
			</Sheet>
		</>
	)
}

const CONTINUE_ACTIONS: IenMobileFooterActionKey[] = [
	"continue-to-plot",
	"continue-to-parties",
	"continue-to-enp",
]

/** Room the fixed footer needs at the end of the page so nothing hides behind it. */
export function ienMobileFooterSpacerClass(footer: IenMobileFooter, withPeek = false): string {
	const rows = footer.actions.length + (footer.status ? 1 : 0) + (withPeek ? 1 : 0)
	return rows > 2
		? "h-[calc(14.5rem+max(1rem,env(safe-area-inset-bottom)))]"
		: rows > 1
			? "h-[calc(10.5rem+max(1rem,env(safe-area-inset-bottom)))]"
			: "h-[calc(6.5rem+max(1rem,env(safe-area-inset-bottom)))]"
}

/**
 * The one sticky footer for the active step. `fixed` pins it to the viewport (one document);
 * `inline` keeps it at the end of its document card (several documents on the page).
 */
export function IenSessionMobileFooter({
	footer,
	placement = "fixed",
	onAction,
	peek,
}: {
	footer: IenMobileFooter
	placement?: "fixed" | "inline"
	onAction: (key: IenMobileFooterActionKey) => void
	/** Optional row above the actions (e.g. the Documents sheet peek on Parties sign). */
	peek?: React.ReactNode
}) {
	return (
		<div
			data-testid="ien-mobile-footer"
			data-placement={placement}
			className={cn(
				"space-y-2",
				placement === "fixed"
					? "bg-background/95 supports-[backdrop-filter]:bg-background/80 fixed inset-x-0 bottom-0 z-40 border-t px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md"
					: "pt-1"
			)}
		>
			{peek ? <div className="border-b pb-3">{peek}</div> : null}
			{footer.status ? (
				<div
					role="status"
					className="text-primary border-primary/20 bg-primary/5 rounded-xl border px-3 py-3 text-center text-sm font-medium"
				>
					{footer.status}
				</div>
			) : null}
			{footer.actions.map(action => (
				<Button
					key={action.key}
					type="button"
					variant={action.variant}
					className={cn(ENP_QUOTE_FOOTER_BUTTON, action.variant === "outline" && "bg-card")}
					disabled={action.disabled || action.loading}
					onClick={() => onAction(action.key)}
				>
					{action.loading ? <Spinner className="mr-2" /> : null}
					{action.label}
					{CONTINUE_ACTIONS.includes(action.key) ? <span aria-hidden>›</span> : null}
				</Button>
			))}
			{footer.hint ? (
				<p className="text-muted-foreground text-right text-xs leading-snug">{footer.hint}</p>
			) : null}
		</div>
	)
}

function partyInitials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return "?"
	return (
		(parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")
	).toUpperCase()
}

/**
 * Mobile ENP /ien-session once the notarial book is updated: one status card (Completed,
 * Synced to notarial book, Notarized) with the principal under a rule. The notarized
 * document itself is in the sheet below.
 */
export function IenSessionCompletedMobileCard({ principalName }: { principalName: string }) {
	return (
		<section
			role="status"
			aria-label="Session completed"
			data-testid="ien-session-completed-mobile"
			className="bg-card rounded-xl border px-4 pt-4 pb-1"
		>
			<div className="flex items-center gap-3">
				<span
					aria-hidden
					className="flex size-10 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
				>
					<HugeiconsIcon icon={Tick02Icon} strokeWidth={2.5} className="size-5" />
				</span>
				<div className="min-w-0 flex-1">
					<p className="text-[17px] leading-tight font-bold tracking-tight">Completed</p>
					<p className="text-muted-foreground mt-0.5 text-sm">Synced to notarial book</p>
				</div>
				<span className="inline-flex h-6 shrink-0 items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
					Notarized
				</span>
			</div>
			<div className="mt-3 flex items-center gap-2.5 border-t py-2.5">
				<span
					aria-hidden
					className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold"
				>
					{partyInitials(principalName)}
				</span>
				<div className="min-w-0">
					<p className="truncate text-sm font-semibold">{principalName}</p>
					<p className="text-muted-foreground text-xs">Principal</p>
				</div>
			</div>
		</section>
	)
}
