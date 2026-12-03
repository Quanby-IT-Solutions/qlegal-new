"use client"

import * as React from "react"
import { createPortal } from "react-dom"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"

type Kind = "transaction" | "appointment" | "secretary"
const steps = [
	{
		target: "files",
		title: "Client and documents",
		description:
			"Choose the client and attach their documents here. On the next step, this panel shows the document preview.",
	},
	{
		target: "details",
		title: "Request details",
		description:
			"Complete the fields in this panel. Use Next to continue to document details, where you enter each document’s type, purpose, and signer information.",
	},
	{
		target: "actions",
		title: "Continue when ready",
		description:
			"Use Next to continue, or Back to review your entries. Missing required fields are highlighted and scrolled into view. The final button submits your request.",
	},
]
function targetFor(index: number) {
	const candidates = document.querySelectorAll<HTMLElement>(
		`[data-create-guide="${steps[index]!.target}"]`
	)
	return (
		Array.from(candidates).find(element => element.getClientRects().length > 0) ??
		(steps[index]!.target === "files"
			? (document.querySelector<HTMLElement>('[aria-label="Document preview"]') ?? undefined)
			: undefined)
	)
}
export function CreatePageGuide({
	kind,
	placement = "actions",
}: {
	kind: Kind
	/** Where the launcher sits, for the reopen hint in the prompt. */
	placement?: "actions" | "header"
}) {
	const [prompt, setPrompt] = React.useState(false)
	const [active, setActive] = React.useState(false)
	const [step, setStep] = React.useState(0)
	const [geometry, setGeometry] = React.useState<{
		left: number
		top: number
		width: number
		height: number
		cardLeft: number
		cardTop: number
	} | null>(null)
	const launcher = React.useRef<HTMLButtonElement>(null)
	const card = React.useRef<HTMLDivElement>(null)
	const key = `create-page-spotlight-v1:${kind}`
	const maskId = React.useId().replace(/:/g, "")
	React.useEffect(() => {
		try {
			setPrompt(localStorage.getItem(key) !== "dismissed")
		} catch {
			setPrompt(true)
		}
	}, [key])
	function remember() {
		try {
			localStorage.setItem(key, "dismissed")
		} catch {}
	}
	function skip() {
		remember()
		setPrompt(false)
	}
	function finish() {
		setActive(false)
		setGeometry(null)
		launcher.current?.focus()
	}
	function start() {
		remember()
		setPrompt(false)
		setStep(0)
		setActive(true)
	}
	React.useEffect(() => {
		if (!active) return
		let frame = 0
		const update = () => {
			const target = targetFor(step)
			if (!target) {
				setGeometry(null)
				return
			}
			const r = target.getBoundingClientRect(),
				w = window.innerWidth,
				h = window.innerHeight
			const left = Math.max(8, r.left - 6),
				top = Math.max(8, r.top - 6)
			const width = Math.max(0, Math.min(w - 8, r.right + 6) - left),
				height = Math.max(0, Math.min(h - 8, r.bottom + 6) - top)
			const cw = Math.min(360, w - 24),
				ch = card.current?.offsetHeight ?? 260
			const rightSpace = w - r.right - 20,
				leftSpace = r.left - 20
			let cardLeft = Math.max(12, Math.min(left, w - cw - 12)),
				cardTop = Math.min(h - ch - 12, top + height + 12)
			if (rightSpace >= cw) {
				cardLeft = r.right + 16
				cardTop = Math.max(12, Math.min(top, h - ch - 12))
			} else if (leftSpace >= cw) {
				cardLeft = r.left - cw - 16
				cardTop = Math.max(12, Math.min(top, h - ch - 12))
			} else if (top >= ch + 24) cardTop = top - ch - 12
			setGeometry({ left, top, width, height, cardLeft, cardTop: Math.max(12, cardTop) })
		}
		const schedule = () => {
			cancelAnimationFrame(frame)
			frame = requestAnimationFrame(update)
		}
		targetFor(step)?.scrollIntoView({ behavior: "instant", block: "start", inline: "nearest" })
		schedule()
		const observer = new ResizeObserver(schedule)
		if (card.current) observer.observe(card.current)
		const target = targetFor(step)
		if (target) observer.observe(target)
		const mutation = new MutationObserver(schedule)
		mutation.observe(document.body, { childList: true, subtree: true })
		window.addEventListener("scroll", schedule, true)
		window.addEventListener("resize", schedule)
		card.current?.focus()
		return () => {
			cancelAnimationFrame(frame)
			observer.disconnect()
			mutation.disconnect()
			window.removeEventListener("scroll", schedule, true)
			window.removeEventListener("resize", schedule)
		}
	}, [active, step])
	const current = steps[step]!
	const title = step === 0 && kind === "transaction" ? "Your notary and documents" : current.title
	const description =
		step === 0 && kind === "transaction"
			? "Check your selected notary and attach your documents here. Consultation documents may be optional. The preview appears here once files are attached."
			: step === 0 && kind === "secretary"
				? "Select an assigned ENP and firm client, then attach their documents. The document preview appears here on the next step."
				: step === 2 && kind === "appointment"
					? "Use Next to complete the document details and continue to the quote. Review fees and required confirmations before sending it to the client."
					: current.description
	return (
		<>
			<Tooltip>
				<TooltipTrigger
					render={
						<Button
							ref={launcher}
							type="button"
							variant="outline"
							size="icon"
							className="size-9 shrink-0"
							aria-label="Start onboarding guide"
							onClick={() => setPrompt(true)}
						/>
					}
				>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.7"
						className="size-4"
						aria-hidden="true"
					>
						<circle cx="12" cy="12" r="9" />
						<path d="m10 8 6 4-6 4Z" strokeLinejoin="round" />
					</svg>
				</TooltipTrigger>
				<TooltipContent>Start guide</TooltipContent>
			</Tooltip>
			<Dialog
				open={prompt}
				onOpenChange={value => {
					if (!value) skip()
				}}
			>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Take a quick tour?</DialogTitle>
						<DialogDescription>
							We’ll highlight the forms and buttons so you know where to begin. You can reopen this
							guide anytime using the guide button{" "}
							{placement === "header" ? "at the top of the page" : "beside Cancel and Next"}.
						</DialogDescription>
					</DialogHeader>
					<div className="flex justify-end gap-2">
						<Button variant="outline" onClick={skip}>
							Skip
						</Button>
						<Button onClick={start}>Start guide</Button>
					</div>
				</DialogContent>
			</Dialog>
			{active &&
				createPortal(
					<div className="fixed inset-0 z-[10000]">
						<svg className="absolute inset-0 size-full" aria-hidden="true">
							<defs>
								<mask id={maskId}>
									<rect width="100%" height="100%" fill="white" />
									{geometry && (
										<rect
											x={geometry.left}
											y={geometry.top}
											width={geometry.width}
											height={geometry.height}
											rx="12"
											fill="black"
										/>
									)}
								</mask>
							</defs>
							<rect
								width="100%"
								height="100%"
								fill="black"
								fillOpacity="0.65"
								mask={`url(#${maskId})`}
							/>
							{geometry && (
								<rect
									x={geometry.left}
									y={geometry.top}
									width={geometry.width}
									height={geometry.height}
									rx="12"
									fill="none"
									stroke="#60a5fa"
									strokeWidth="2"
								/>
							)}
						</svg>
						<div
							ref={card}
							role="dialog"
							aria-modal="true"
							aria-labelledby="create-guide-title"
							aria-describedby="create-guide-description"
							tabIndex={-1}
							className="bg-card text-card-foreground fixed max-h-[80dvh] w-[min(360px,calc(100vw-24px))] space-y-3 overflow-y-auto rounded-2xl border p-5 shadow-xl outline-none"
							style={{ left: geometry?.cardLeft ?? 12, top: geometry?.cardTop ?? 12 }}
							onKeyDown={event => {
								if (event.key === "Escape") {
									event.preventDefault()
									finish()
								}
								if (event.key === "Tab") {
									const buttons = Array.from(
										event.currentTarget.querySelectorAll<HTMLButtonElement>("button")
									)
									const first = buttons[0],
										last = buttons[buttons.length - 1]
									if (
										event.shiftKey &&
										(document.activeElement === first || document.activeElement === card.current)
									) {
										event.preventDefault()
										last?.focus()
									} else if (!event.shiftKey && document.activeElement === last) {
										event.preventDefault()
										first?.focus()
									}
								}
							}}
						>
							<p className="text-primary text-xs font-medium">
								{step + 1} of {steps.length}
							</p>
							<h2 id="create-guide-title" className="font-semibold">
								{title}
							</h2>
							<p id="create-guide-description" className="text-muted-foreground text-sm leading-6">
								{description}
							</p>
							<div className="flex items-center justify-between gap-2 border-t pt-3">
								<Button size="sm" variant="ghost" onClick={finish}>
									Skip
								</Button>
								<div className="flex gap-2">
									{step > 0 && (
										<Button size="sm" variant="outline" onClick={() => setStep(step - 1)}>
											Back
										</Button>
									)}
									<Button
										size="sm"
										onClick={() => {
											if (step === steps.length - 1) finish()
											else setStep(step + 1)
										}}
									>
										{step === steps.length - 1 ? "Done" : "Next"}
									</Button>
								</div>
							</div>
						</div>
					</div>,
					document.body
				)}
		</>
	)
}
