"use client"

import * as React from "react"

import type { GuidedStep, GuidedWizard } from "./guided-upload-steps"

/** Pause between a pick and the guide moving on, so the choice is seen. */
export const GUIDE_ADVANCE_DELAY_MS = 450
const BLUR_CONFIRM_DELAY_MS = 250
const FILE_CONFIRM_DELAY_MS = 700
/** Where the current field sits below the top of the scrollport after the guide scrolls. */
/** Leave room above the field for the current-field glow inside the clipped scroller. */
const SCROLL_TOP_OFFSET_PX = 120

/** `paused`: the user pressed Exit guide. `incomplete`: the guide finished, then a required field was cleared. */
export type GuideBarKind = "guide" | "paused" | "incomplete" | "all-set" | null

export interface GuidePointer {
	top: number
	left: number
	width: number
}

export interface UploadGuide {
	enabled: boolean
	/** True while the guide is highlighting a field. */
	active: boolean
	paused: boolean
	current: GuidedStep | null
	position: number
	total: number
	pointer: GuidePointer | null
	bar: GuideBarKind
	liveText: string
	/** Kept false so the modal does not reserve empty scroll room under the form. */
	spacer: boolean
	confirm: (id: string) => void
	exit: () => void
	resume: () => void
	restart: () => void
	/** Call when the user presses "Next: Document details" (or the footer button for a step). */
	noteNextPressed: () => void
	handlers: {
		onKeyDownCapture: (event: React.KeyboardEvent) => void
		onInputCapture: (event: React.FormEvent) => void
		onPointerDownCapture: (event: React.PointerEvent) => void
		onFocusCapture: (event: React.FocusEvent) => void
		onBlurCapture: (event: React.FocusEvent) => void
	}
}

interface UseUploadGuideOptions {
	enabled: boolean
	wizard: GuidedWizard
	steps: readonly GuidedStep[]
	/** The modal's own scrollport. The guide never scrolls the page behind it. */
	scrollRef: React.RefObject<HTMLElement | null>
	/** Element that contains every `data-guide-field` anchor, footer included. */
	rootRef: React.RefObject<HTMLElement | null>
	/** The document page currently shown (multi-document). */
	documentPage: number
	showDocumentPage: (index: number) => void
}

function anchorOf(root: HTMLElement | null, step: GuidedStep): HTMLElement | null {
	return root?.querySelector<HTMLElement>(`[data-guide-field="${step.anchor}"]`) ?? null
}

function prefersReducedMotion(): boolean {
	return typeof window !== "undefined" && typeof window.matchMedia === "function"
		? window.matchMedia("(prefers-reduced-motion: reduce)").matches
		: false
}

function isCoarsePointer(): boolean {
	return typeof window !== "undefined" && typeof window.matchMedia === "function"
		? window.matchMedia("(pointer: coarse)").matches
		: false
}

export function useUploadGuide({
	enabled,
	wizard,
	steps,
	scrollRef,
	rootRef,
	documentPage,
	showDocumentPage,
}: UseUploadGuideOptions): UploadGuide {
	const [confirmed, setConfirmed] = React.useState<ReadonlySet<string>>(new Set())
	const [runDone, setRunDone] = React.useState<ReadonlySet<string>>(new Set())
	const [jumpId, setJumpId] = React.useState<string | null>(null)
	const [guideOn, setGuideOn] = React.useState<Record<GuidedWizard, boolean>>({
		request: true,
		details: true,
	})
	/** "Exit guide" pauses the guide for both steps until "Resume guide". */
	const [paused, setPaused] = React.useState(false)
	const [resumedAt, setResumedAt] = React.useState<string | null>(null)
	const [pointer, setPointer] = React.useState<GuidePointer | null>(null)

	const interacted = React.useRef(false)
	const touched = React.useRef<Set<string>>(new Set())
	/** Restart focuses the first field and blurs whatever was focused. That blur is not the user leaving a step. */
	const ignoreBlur = React.useRef(false)
	const stepsRef = React.useRef<readonly GuidedStep[]>(steps)
	const prevKeys = React.useRef<Map<string, string | undefined>>(new Map())
	const prevApplicable = React.useRef<Set<string> | null>(null)
	const timers = React.useRef<Set<number>>(new Set())
	stepsRef.current = steps

	React.useEffect(() => {
		const pending = timers.current
		return () => {
			for (const timer of pending) window.clearTimeout(timer)
		}
	}, [])

	const mySteps = React.useMemo(() => steps.filter(step => step.wizard === wizard), [steps, wizard])
	const isComplete = React.useCallback(
		(step: GuidedStep) =>
			step.valid &&
			(confirmed.has(step.id) || (step.coveredBy ? confirmed.has(step.coveredBy) : false)),
		[confirmed]
	)
	const incomplete = mySteps.filter(step => !isComplete(step))
	const active = enabled && guideOn[wizard] && !paused
	const jumpStep = jumpId ? incomplete.find(step => step.id === jumpId) : undefined
	const current = active ? (jumpStep ?? incomplete[0] ?? null) : null
	const doneInRun = mySteps.filter(step => runDone.has(step.id) && isComplete(step)).length
	const total = doneInRun + incomplete.length
	const position = Math.min(total, doneInRun + 1)

	const confirm = React.useCallback((id: string) => {
		setConfirmed(previous => (previous.has(id) ? previous : new Set(previous).add(id)))
		setRunDone(previous => (previous.has(id) ? previous : new Set(previous).add(id)))
		setJumpId(value => (value === id ? null : value))
	}, [])

	const later = React.useCallback((callback: () => void, ms: number) => {
		const timer = window.setTimeout(() => {
			timers.current.delete(timer)
			callback()
		}, ms)
		timers.current.add(timer)
	}, [])

	const scheduleConfirm = React.useCallback(
		(id: string, ms: number) => {
			later(() => {
				const step = stepsRef.current.find(candidate => candidate.id === id)
				if (step?.valid) confirm(id)
			}, ms)
		},
		[confirm, later]
	)

	// The guide finishes by itself when nothing required is left.
	React.useEffect(() => {
		if (!enabled || !guideOn[wizard] || mySteps.length === 0 || incomplete.length > 0) return
		setGuideOn(value => ({ ...value, [wizard]: false }))
	}, [enabled, guideOn, wizard, mySteps.length, incomplete.length])

	// Choices and list picks advance when their value changes while they are the current step.
	React.useEffect(() => {
		const keys = prevKeys.current
		for (const step of steps) {
			const before = keys.get(step.id)
			const seen = keys.has(step.id)
			keys.set(step.id, step.autoKey)
			if (!active || !current || current.id !== step.id || !seen) continue
			if (step.autoKey !== undefined && step.autoKey !== before && step.valid) {
				interacted.current = true
				scheduleConfirm(step.id, GUIDE_ADVANCE_DELAY_MS)
			}
		}
	})

	// Auto steps (file uploaded, mobile saved, notary or time picked) advance once valid.
	React.useEffect(() => {
		if (!active || !current || current.kind !== "auto" || !current.valid) return
		interacted.current = true
		scheduleConfirm(current.id, FILE_CONFIRM_DELAY_MS)
	}, [active, current, scheduleConfirm])

	// Fields that newly apply after the guide finished (e.g. IEN adds "who are you signing for") reopen it for just those.
	React.useEffect(() => {
		const ids = new Set(steps.filter(step => step.wizard === "details").map(step => step.id))
		const previous = prevApplicable.current
		prevApplicable.current = ids
		if (!enabled || !previous || guideOn.details || paused) return
		const added = steps.filter(
			step => step.wizard === "details" && !previous.has(step.id) && !isComplete(step)
		)
		if (added.length === 0) return
		interacted.current = true
		setRunDone(new Set())
		setGuideOn(value => ({ ...value, details: true }))
	}, [steps, enabled, guideOn.details, paused, isComplete])

	const restart = React.useCallback(() => {
		ignoreBlur.current = true
		for (const timer of timers.current) window.clearTimeout(timer)
		timers.current.clear()
		interacted.current = true
		setConfirmed(
			previous => new Set([...previous].filter(id => !mySteps.some(step => step.id === id)))
		)
		setRunDone(new Set())
		setJumpId(null)
		setResumedAt(null)
		setPaused(false)
		setGuideOn(value => ({ ...value, [wizard]: true }))
		later(() => {
			ignoreBlur.current = false
		}, 0)
	}, [later, mySteps, wizard])

	const exit = React.useCallback(() => {
		setPaused(true)
		setResumedAt(null)
		setJumpId(null)
	}, [])

	const resume = React.useCallback(() => {
		interacted.current = true
		// Fields filled while paused count as done. Prefilled/default fields still need their confirm.
		const done = mySteps
			.filter(
				step =>
					step.kind !== "next" && step.valid && (!step.prefilled || touched.current.has(step.id))
			)
			.map(step => step.id)
		const next = mySteps.find(
			step =>
				!(
					step.valid &&
					(confirmed.has(step.id) ||
						done.includes(step.id) ||
						(step.coveredBy ? confirmed.has(step.coveredBy) : false))
				)
		)
		if (done.length > 0) {
			setConfirmed(previous => new Set([...previous, ...done]))
			setRunDone(previous => new Set([...previous, ...done]))
		}
		if (!guideOn[wizard]) setRunDone(new Set(done))
		setPaused(false)
		setJumpId(null)
		setGuideOn(value => ({ ...value, [wizard]: true }))
		setResumedAt(next?.id ?? null)
	}, [confirmed, guideOn, mySteps, wizard])

	const noteNextPressed = React.useCallback(() => {
		interacted.current = true
		confirm("next")
	}, [confirm])

	// Decorate the anchors: dim what is ahead, highlight the current field, tick what is done.
	React.useLayoutEffect(() => {
		const root = rootRef.current
		if (!root) return
		root
			.querySelectorAll("[data-guide-state]")
			.forEach(element => element.removeAttribute("data-guide-state"))
		if (!active) return
		for (const step of mySteps) {
			const element = anchorOf(root, step)
			if (!element) continue
			if (step.kind === "next" && current?.id !== step.id) continue
			element.setAttribute(
				"data-guide-state",
				current?.id === step.id ? "current" : isComplete(step) ? "done" : "upcoming"
			)
		}
	})

	// Where the arrow and badge go, in the scrollport's own coordinates. Measures the DOM after every
	// render (layout shifts as answers appear); setState bails out when nothing moved.
	// eslint-disable-next-line react-hooks/exhaustive-deps
	React.useLayoutEffect(() => {
		const scroller = scrollRef.current
		const element = current && current.kind !== "next" ? anchorOf(rootRef.current, current) : null
		if (!scroller || !element) {
			setPointer(previous => (previous ? null : previous))
			return
		}
		const box = element.getBoundingClientRect()
		const frame = scroller.getBoundingClientRect()
		const next: GuidePointer = {
			top: Math.round(box.top - frame.top + scroller.scrollTop),
			left: Math.round(box.left - frame.left + scroller.scrollLeft),
			width: Math.round(box.width),
		}
		setPointer(previous =>
			previous &&
			previous.top === next.top &&
			previous.left === next.left &&
			previous.width === next.width
				? previous
				: next
		)
	})
	React.useEffect(() => {
		const scroller = scrollRef.current
		if (!scroller || typeof ResizeObserver === "undefined") return
		const observer = new ResizeObserver(() =>
			setPointer(previous => (previous ? { ...previous } : previous))
		)
		observer.observe(scroller)
		return () => observer.disconnect()
	}, [scrollRef])

	// Bring the current field into view and focus it. Runs only after the first user action.
	const currentId = current?.id ?? null
	const pageHandledFor = React.useRef<string | null>(null)
	React.useLayoutEffect(() => {
		if (!interacted.current || !current) return
		const scroller = scrollRef.current
		if (!scroller || current.kind === "next") return
		if (current.docIndex !== undefined && current.docIndex !== documentPage) {
			// Switch pages once per step; if the user then browses documents by hand, leave them there.
			if (pageHandledFor.current !== current.id) {
				pageHandledFor.current = current.id
				showDocumentPage(current.docIndex)
			}
			return
		}
		const element = anchorOf(rootRef.current, current)
		if (!element) return
		if (typeof scroller.scrollTo === "function") {
			const delta = element.getBoundingClientRect().top - scroller.getBoundingClientRect().top
			scroller.scrollTo({
				top: Math.max(0, scroller.scrollTop + delta - SCROLL_TOP_OFFSET_PX),
				behavior: prefersReducedMotion() ? "auto" : "smooth",
			})
		}
		const target = isCoarsePointer()
			? null
			: (element.querySelector<HTMLElement>("[role=radio][aria-checked=true]") ??
				element.querySelector<HTMLElement>(
					"input:not([readonly]):not([type=hidden]), [role=combobox], [role=radio], button"
				))
		if (target) target.focus({ preventScroll: true })
		else {
			element.tabIndex = -1
			element.focus({ preventScroll: true })
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [currentId, documentPage])
	// Each wizard step opens at its top (not on first mount).
	const shownWizard = React.useRef(wizard)
	React.useEffect(() => {
		if (shownWizard.current === wizard) return
		shownWizard.current = wizard
		if (enabled) scrollRef.current?.scrollTo?.({ top: 0 })
	}, [enabled, scrollRef, wizard])

	const stepFor = (target: EventTarget | null): GuidedStep | undefined => {
		if (!(target instanceof Node)) return undefined
		return mySteps.find(step => anchorOf(rootRef.current, step)?.contains(target))
	}

	const handlers: UploadGuide["handlers"] = {
		onPointerDownCapture(event) {
			const target = event.target as HTMLElement
			const step = stepFor(target)
			if (!step) return
			if (target.closest?.("[role=radio]")) touched.current.add(step.id)
			// Clicking a dimmed, unfinished field moves the guide there. Finished fields just edit.
			if (active && !isComplete(step) && step.id !== current?.id) setJumpId(step.id)
		},
		onFocusCapture(event) {
			if (!active) return
			const step = stepFor(event.target)
			if (step && !isComplete(step) && step.id !== current?.id) setJumpId(step.id)
		},
		onInputCapture(event) {
			const step = stepFor(event.target)
			if (step) touched.current.add(step.id)
		},
		onKeyDownCapture(event) {
			if (!active || event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return
			// The upload sits inside one <form>: Enter must not submit it while the guide runs.
			const step = stepFor(event.target)
			// Fields with their own Enter behavior (mobile number save, pickers) keep it.
			if (step?.kind === "auto") return
			event.preventDefault()
			const element = step ? anchorOf(rootRef.current, step) : null
			if (!step || !element) return
			const inputs = Array.from(
				element.querySelectorAll<HTMLInputElement>("input:not([readonly]):not([type=hidden])")
			)
			const index = inputs.indexOf(event.target)
			if (index >= 0 && index < inputs.length - 1) inputs[index + 1]!.focus()
			else if (
				step.valid &&
				(step.kind === "text" || step.kind === "select" || step.kind === "confirm")
			) {
				interacted.current = true
				confirm(step.id)
			}
		},
		onBlurCapture(event) {
			if (!active || ignoreBlur.current) return
			const step = stepFor(event.target)
			if (!step || step.kind !== "text") return
			const element = anchorOf(rootRef.current, step)
			if (element && event.relatedTarget instanceof Node && element.contains(event.relatedTarget))
				return
			later(() => {
				const latest = stepsRef.current.find(candidate => candidate.id === step.id)
				if (latest?.valid) confirm(step.id)
			}, BLUR_CONFIRM_DELAY_MS)
		},
	}

	let bar: GuideBarKind = null
	if (enabled) {
		if (active && current) bar = "guide"
		else if (paused && incomplete.length > 0) bar = "paused"
		else if (!active && incomplete.length > 0 && mySteps.some(step => confirmed.has(step.id)))
			bar = "incomplete"
		else if (mySteps.length > 0 && confirmed.size > 0 && incomplete.length === 0) bar = "all-set"
	}

	let liveText = ""
	if (enabled) {
		if (paused && incomplete.length > 0) liveText = "Guide paused. Use Resume guide to continue."
		else if (current && resumedAt === current.id)
			liveText = `Guide resumed at Step ${position} of ${total}: ${current.label}. ${current.hint}.`
		else if (current) liveText = `Step ${position} of ${total}: ${current.label}. ${current.hint}.`
		else if (bar === "all-set")
			liveText =
				wizard === "details" ? "Guide finished. All set — review and submit." : "Guide finished."
	}

	return {
		enabled,
		active,
		paused,
		current,
		position,
		total,
		pointer,
		bar,
		liveText,
		spacer: false,
		confirm,
		exit,
		resume,
		restart,
		noteNextPressed,
		handlers,
	}
}
