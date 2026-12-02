"use client"

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react"
import { PenTool, RotateCcw, Save, Type, Upload, User } from "lucide-react"
import { toast } from "sonner"

import { computeCanvasBackingSize } from "./canvas-size.js"
import {
	DEFAULT_REMOVAL_STRENGTH,
	MAX_REMOVAL_STRENGTH,
	MIN_REMOVAL_STRENGTH,
	SIGNATURE_UPLOAD_MAX_BYTES,
	SignatureUploadError,
	isAllowedSignatureImageFile,
	isHeicSignatureFile,
	loadSignatureUpload,
	renderProcessedSignature,
	type InkMode,
	type SignatureAnalysis,
} from "./remove-signature-background.js"
import { Button, Input, Label, Tabs, TabsContent, TabsList, TabsTrigger } from "./ui.js"

/** Slider re-keying waits this long after the last change, so dragging stays smooth. */
const UPLOAD_REKEY_DEBOUNCE_MS = 120

const INK_CHOICES: ReadonlyArray<{ value: InkMode; label: string }> = [
	{ value: "auto", label: "Auto" },
	{ value: "black", label: "Black" },
	{ value: "blue", label: "Blue" },
]

/** The four ways a signature can be produced, in tab order. */
type SignatureTab = "draw" | "type" | "upload" | "default"

/** How a signature was produced, as recorded on the field. */
export type SignatureType = "drawn" | "typed" | "uploaded" | "default"

/** True when any pixel on the canvas is not fully transparent. */
function canvasHasInk(canvas: HTMLCanvasElement): boolean {
	if (canvas.width === 0 || canvas.height === 0) return false
	const context = canvas.getContext("2d")
	if (!context) return false

	const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
	for (let index = 3; index < data.length; index += 4) {
		if (data[index] !== 0) return true
	}
	return false
}

export interface SignaturePadRef {
	clear: () => void
	isEmpty: () => boolean
	getSignatureData: () => string | null
	getSignatureText: () => string
	getSignatureType: () => SignatureType | null
}

export interface SignaturePadProps {
	ref?: Ref<SignaturePadRef>
	/** Fires whenever the pad gains or loses usable signature content. */
	onSignatureChange?: (hasSignature: boolean) => void
	/**
	 * The signer's saved signature, or null when they have none.
	 *
	 * Previously fetched inside this component through the oRPC client. The pad
	 * is now a pure input: whoever renders it owns the query, so it can be
	 * rendered in a preview page or a test with no API client at all.
	 */
	defaultSignature?: string | null
	/**
	 * The signer's saved typed name, when the saved mark is a typed signature
	 * rather than an image. Shown on the Default tab in a signature-style font.
	 */
	defaultTypedText?: string | null
	/**
	 * Whether that saved signature is still being fetched.
	 *
	 * Drives the Default tab's spinner. Without it the tab would show "no
	 * default signature" for the duration of the request and tell the signer
	 * something untrue.
	 */
	isLoadingDefaultSignature?: boolean
	/**
	 * Persists the current mark as the signer's default.
	 *
	 * Optional and additive: when it is omitted no save control is rendered at
	 * all. `UnifiedSignatureDialog` deliberately does not pass it — it offers
	 * the same choice as a checkbox tied to submitting the field — so this is
	 * for standalone uses of the pad (a profile page, say) where there is no
	 * surrounding form to hang the choice off.
	 */
	onSaveAsDefault?: (dataUrl: string) => void
	className?: string
}

export function SignaturePad({
	ref,
	onSignatureChange,
	defaultSignature,
	defaultTypedText,
	isLoadingDefaultSignature = false,
	onSaveAsDefault,
	className,
}: SignaturePadProps) {
	const canvasRef = useRef<HTMLCanvasElement | null>(null)
	const [isDrawing, setIsDrawing] = useState(false)
	const [signatureText, setSignatureText] = useState("")
	const [uploadedImage, setUploadedImage] = useState<string | null>(null)
	const [uploadBusy, setUploadBusy] = useState(false)
	const [uploadStrength, setUploadStrength] = useState(DEFAULT_REMOVAL_STRENGTH)
	const [uploadInk, setUploadInk] = useState<InkMode>("auto")
	const [keepOriginalUpload, setKeepOriginalUpload] = useState(false)
	const [hasProcessedUpload, setHasProcessedUpload] = useState(false)
	const [uploadIsTransparent, setUploadIsTransparent] = useState(false)
	const uploadAnalysisRef = useRef<SignatureAnalysis | null>(null)
	const originalUploadRef = useRef<string | null>(null)
	const processedUploadRef = useRef<string | null>(null)
	const uploadStrengthRef = useRef(DEFAULT_REMOVAL_STRENGTH)
	const uploadInkRef = useRef<InkMode>("auto")
	const keepOriginalUploadRef = useRef(false)
	const rekeyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

	useEffect(
		() => () => {
			if (rekeyTimerRef.current) clearTimeout(rekeyTimerRef.current)
		},
		[]
	)

	/**
	 * Mirrors of the state the imperative handle reports on.
	 *
	 * The handle is read by the parent from inside `onSignatureChange`, which
	 * fires synchronously from an event handler — before React re-renders and
	 * therefore before `useImperativeHandle` rebuilds. Reading state there
	 * returned the value from the *previous* render, so a typed or uploaded
	 * signature reported its type as `null` and could never be submitted.
	 * Drawing was unaffected only because it inspects canvas pixels directly.
	 */
	const signatureTextRef = useRef("")
	const uploadedImageRef = useRef<string | null>(null)
	const useDefaultInDrawRef = useRef(false)

	/**
	 * The tab, derived rather than stored.
	 *
	 * `null` means the signer has not picked one yet, so the saved signature
	 * decides. A plain `useState(defaultSignature ? "default" : "draw")` cannot
	 * express that: the signature usually arrives after mount, by which point
	 * the initialiser has already settled on "draw", and the signer is left
	 * staring at an empty canvas despite having a saved signature. Correcting
	 * that from an effect would be a cascading render — deriving it costs
	 * nothing and cannot fall out of step.
	 */
	const savedTypedText = defaultTypedText?.trim() ?? ""
	const hasSavedDefault = Boolean(defaultSignature) || Boolean(savedTypedText)
	const [chosenTab, setChosenTab] = useState<SignatureTab | null>(null)
	const activeTab: SignatureTab = chosenTab ?? (hasSavedDefault ? "default" : "draw")

	// Mirror for the callbacks below, which run before React has re-rendered
	// (and, in `checkHasSignature`'s case, from a timeout scheduled during a tab
	// change, where a captured `activeTab` would be the tab being left).
	const activeTabRef = useRef<SignatureTab>(activeTab)
	useEffect(() => {
		activeTabRef.current = activeTab
	}, [activeTab])

	/** Whether the signer pressed "Use Default" while on the Draw tab. */
	const [useDefaultInDraw, setUseDefaultInDraw] = useState(false)
	const [detectedSignature, setDetectedSignature] = useState(false)

	/**
	 * Whether there is something to apply.
	 *
	 * The Default tab is always ready when a saved signature exists — opening it
	 * *is* the choice — so that case is derived rather than waiting for a
	 * detection pass to set state. Everything else (ink on the canvas, typed
	 * text, an upload) is detected and recorded in `detectedSignature`.
	 */
	const hasSignature = detectedSignature || (activeTab === "default" && hasSavedDefault)

	/**
	 * The last drawing, kept so it survives the Draw tab being unmounted.
	 *
	 * Inactive tab panels are unmounted, and a canvas bitmap goes with the
	 * element — so switching to Type and back silently wiped a signature the
	 * signer had already drawn.
	 */
	const savedDrawingRef = useRef<string | null>(null)

	const rememberDrawing = useCallback(() => {
		const canvas = canvasRef.current
		if (!canvas || canvas.width === 0) return
		savedDrawingRef.current = canvas.toDataURL()
	}, [])

	const clearCanvas = useCallback(() => {
		savedDrawingRef.current = null

		const canvas = canvasRef.current
		if (!canvas) return

		const context = canvas.getContext("2d")
		if (!context) return

		context.clearRect(0, 0, canvas.width, canvas.height)
		context.globalCompositeOperation = "source-over"
	}, [])

	// Latest-value ref so the imperative handle and the canvas event handlers
	// can notify the parent without being rebuilt on every prop change.
	const onSignatureChangeRef = useRef(onSignatureChange)
	useEffect(() => {
		onSignatureChangeRef.current = onSignatureChange
	}, [onSignatureChange])

	const notify = useCallback((value: boolean) => {
		setDetectedSignature(value)
		onSignatureChangeRef.current?.(value)
	}, [])

	/** The current mark, read through refs so it is safe to call mid-event. */
	const readSignatureData = useCallback((): string | null => {
		const tab = activeTabRef.current

		if (tab === "draw") {
			if (useDefaultInDrawRef.current && defaultSignature) return defaultSignature
			return canvasRef.current?.toDataURL() ?? null
		}
		if (tab === "upload") return uploadedImageRef.current
		if (tab === "default") {
			// Being on this tab is the choice. Requiring a separate "Use Default"
			// click meant every field cost two clicks instead of one, and the pad
			// remounts per field so it never stuck.
			return defaultSignature ?? null
		}
		return null
	}, [defaultSignature])

	const readSignatureType = useCallback((): SignatureType | null => {
		// Refs, not state: the handle is called before React has re-rendered, so
		// state here is the previous render's value.
		const tab = activeTabRef.current

		if (tab === "draw") {
			if (useDefaultInDrawRef.current) return "default"
			const canvas = canvasRef.current
			if (canvas && canvasHasInk(canvas)) return "drawn"
			return null
		}
		if (tab === "type") return signatureTextRef.current.trim().length > 0 ? "typed" : null
		if (tab === "upload") return uploadedImageRef.current !== null ? "uploaded" : null
		if (tab === "default") {
			if (defaultSignature) return "default"
			return savedTypedText ? "typed" : null
		}
		return null
	}, [defaultSignature, savedTypedText])

	useImperativeHandle(
		ref,
		() => ({
			clear: () => {
				clearCanvas()
				setSignatureText("")
				signatureTextRef.current = ""
				setUploadedImage(null)
				uploadedImageRef.current = null
				if (rekeyTimerRef.current) clearTimeout(rekeyTimerRef.current)
				uploadAnalysisRef.current = null
				originalUploadRef.current = null
				processedUploadRef.current = null
				keepOriginalUploadRef.current = false
				setHasProcessedUpload(false)
				setKeepOriginalUpload(false)
				setUploadIsTransparent(false)
				setUseDefaultInDraw(false)
				useDefaultInDrawRef.current = false
				notify(false)
			},
			isEmpty: () => !hasSignature,
			getSignatureData: readSignatureData,
			getSignatureText: () => {
				const tab = activeTabRef.current
				if (tab === "default" && !defaultSignature && savedTypedText) return savedTypedText
				return signatureTextRef.current
			},
			getSignatureType: readSignatureType,
		}),
		[hasSignature, clearCanvas, notify, readSignatureData, readSignatureType, defaultSignature, savedTypedText]
	)

	const getCanvasCoordinates = (
		event: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
	) => {
		const canvas = canvasRef.current
		if (!canvas) return { x: 0, y: 0 }

		const rect = canvas.getBoundingClientRect()

		let clientX: number
		let clientY: number

		if ("touches" in event) {
			const touch = event.touches[0] ?? event.changedTouches[0]
			if (!touch) return { x: 0, y: 0 }
			clientX = touch.clientX
			clientY = touch.clientY
		} else {
			clientX = event.clientX
			clientY = event.clientY
		}

		return {
			// CSS pixels: the context is scaled by the device pixel ratio, so
			// multiplying by the buffer-to-box ratio here would apply it twice.
			x: clientX - rect.left,
			y: clientY - rect.top,
		}
	}

	const checkHasSignature = useCallback(() => {
		// Refs throughout: this runs from a `setTimeout` scheduled during a tab
		// change, so a captured `activeTab` would be the tab being left, not the
		// one being entered. Reading state here sent a switch to Default down the
		// draw branch, found an empty canvas, and reported "no signature".
		const tab = activeTabRef.current
		let hasData = false

		if (tab === "draw") {
			if (useDefaultInDrawRef.current && defaultSignature) {
				hasData = true
			} else {
				const canvas = canvasRef.current
				hasData = canvas ? canvasHasInk(canvas) : false
			}
		} else if (tab === "type") {
			hasData = signatureTextRef.current.trim().length > 0
		} else if (tab === "upload") {
			hasData = uploadedImageRef.current !== null
		} else if (tab === "default") {
			// The saved signature is ready to apply as soon as the tab is open.
			hasData = Boolean(defaultSignature) || Boolean((defaultTypedText ?? "").trim())
		}

		notify(hasData)
	}, [defaultSignature, defaultTypedText, notify])

	// The saved mark is selected as soon as Default opens, including when the
	// query resolves after mount. Notify after the imperative handle commits so
	// the dialog can read the selected mark and enable Apply without another click.
	useEffect(() => {
		if (activeTab === "default") {
			onSignatureChangeRef.current?.(
				Boolean(defaultSignature) || Boolean((defaultTypedText ?? "").trim())
			)
		}
	}, [activeTab, defaultSignature, defaultTypedText])

	const startDrawing = (
		event: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
	) => {
		event.preventDefault()
		// Drawing is an explicit choice too: a late saved-signature query must
		// not switch away from ink the signer has just started entering.
		setChosenTab("draw")
		setIsDrawing(true)
		useDefaultInDrawRef.current = false
		setUseDefaultInDraw(false)

		const canvas = canvasRef.current
		if (!canvas) return

		const context = canvas.getContext("2d")
		if (!context) return

		const { x, y } = getCanvasCoordinates(event)

		context.lineWidth = 2
		context.lineCap = "round"
		context.lineJoin = "round"
		context.strokeStyle = "#000"
		context.globalCompositeOperation = "source-over"

		// A tap used to leave nothing at all: the path had a single point, and
		// stroking a zero-length path is not painted by every engine — WebKit
		// in particular drops it. An explicit arc is painted everywhere, so a
		// dot, or a quick initial, now registers.
		context.beginPath()
		context.fillStyle = "#000"
		context.arc(x, y, context.lineWidth / 2, 0, Math.PI * 2)
		context.fill()

		// Fresh path for the stroke, so the dot is not re-filled on every move.
		context.beginPath()
		context.moveTo(x, y)
	}

	const draw = (
		event: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
	) => {
		if (!isDrawing) return
		event.preventDefault()

		const canvas = canvasRef.current
		if (!canvas) return

		const context = canvas.getContext("2d")
		if (!context) return

		const { x, y } = getCanvasCoordinates(event)

		context.lineTo(x, y)
		context.stroke()

		context.beginPath()
		context.moveTo(x, y)
	}

	const stopDrawing = () => {
		if (isDrawing) {
			canvasRef.current?.getContext("2d")?.stroke()
			// Remembered here so the drawing survives the tab being switched
			// away and back, which unmounts the canvas and with it the bitmap.
			rememberDrawing()
		}
		setIsDrawing(false)
		checkHasSignature()
	}

	const handleTextChange = useCallback(
		(value: string) => {
			signatureTextRef.current = value
			setSignatureText(value)
			notify(value.trim().length > 0)
		},
		[notify]
	)

	const commitUpload = useCallback(
		(processed: string | null, original: string, keepOriginal: boolean) => {
			const value = keepOriginal || !processed ? original : processed
			uploadedImageRef.current = value
			setUploadedImage(value)
			notify(true)
		},
		[notify]
	)

	const resetUpload = useCallback(() => {
		if (rekeyTimerRef.current) clearTimeout(rekeyTimerRef.current)
		uploadAnalysisRef.current = null
		originalUploadRef.current = null
		processedUploadRef.current = null
		uploadedImageRef.current = null
		keepOriginalUploadRef.current = false
		setUploadedImage(null)
		setHasProcessedUpload(false)
		setKeepOriginalUpload(false)
		setUploadIsTransparent(false)
		notify(false)
	}, [notify])

	const showUploadError = useCallback((error: unknown, file: File) => {
		const heic = (error instanceof SignatureUploadError && error.code === "HEIC") || isHeicSignatureFile(file)
		if (heic) {
			toast.error("That image could not be read", {
				description:
					"Photos from an iPhone are often HEIC, which browsers cannot " +
					"display. Choose a PNG or JPG, or draw your signature instead.",
			})
		} else if (error instanceof SignatureUploadError && error.code === "TOO_LARGE") {
			toast.error(error.message)
		} else {
			toast.error("That image could not be read", {
				description:
					error instanceof Error ? error.message : "Choose a PNG or JPG, or draw your signature instead.",
			})
		}
	}, [])

	const handleFileUpload = useCallback(
		(event: React.ChangeEvent<HTMLInputElement>) => {
			const input = event.target
			const file = input.files?.[0]
			if (!file) return

			if (isHeicSignatureFile(file) && !isAllowedSignatureImageFile(file)) {
				showUploadError(new SignatureUploadError("HEIC", "HEIC"), file)
				input.value = ""
				return
			}
			if (!isAllowedSignatureImageFile(file)) {
				toast.error("Please choose a PNG or JPG image")
				input.value = ""
				return
			}
			if (file.size > SIGNATURE_UPLOAD_MAX_BYTES) {
				toast.error("That image is too large. Please choose a PNG or JPG up to 5 MB.")
				input.value = ""
				return
			}

			if (rekeyTimerRef.current) clearTimeout(rekeyTimerRef.current)
			setUploadBusy(true)
			void (async () => {
				try {
					const prepared = await loadSignatureUpload(file, DEFAULT_REMOVAL_STRENGTH, "auto")
					uploadAnalysisRef.current = prepared.analysis
					originalUploadRef.current = prepared.originalDataUrl
					processedUploadRef.current = prepared.processedDataUrl
					uploadStrengthRef.current = DEFAULT_REMOVAL_STRENGTH
					uploadInkRef.current = "auto"
					setUploadStrength(DEFAULT_REMOVAL_STRENGTH)
					setUploadInk("auto")
					setUploadIsTransparent(prepared.analysis.kind === "transparent")
					setHasProcessedUpload(prepared.processedDataUrl !== null)
					const keepOriginal = prepared.processedDataUrl === null
					keepOriginalUploadRef.current = keepOriginal
					setKeepOriginalUpload(keepOriginal)
					if (keepOriginal) {
						toast.info("No signature was found to isolate. The original image is kept.")
					}
					commitUpload(prepared.processedDataUrl, prepared.originalDataUrl, keepOriginal)
				} catch (error) {
					showUploadError(error, file)
					resetUpload()
					input.value = ""
				} finally {
					setUploadBusy(false)
				}
			})()
		},
		[commitUpload, resetUpload, showUploadError]
	)

	/** Re-key the cached analysis with the latest slider and ink choice. */
	const rekeyUpload = useCallback(() => {
		rekeyTimerRef.current = null
		const analysis = uploadAnalysisRef.current
		const original = originalUploadRef.current
		if (!analysis || !original) return
		try {
			const processed = renderProcessedSignature(analysis, uploadStrengthRef.current, uploadInkRef.current)
			processedUploadRef.current = processed
			setHasProcessedUpload(processed !== null)
			if (!processed) {
				toast.info("No signature was found at this setting.")
				return
			}
			if (!keepOriginalUploadRef.current) commitUpload(processed, original, false)
		} catch (error) {
			processedUploadRef.current = null
			setHasProcessedUpload(false)
			toast.error(error instanceof Error ? error.message : "Could not process that signature image.")
		}
	}, [commitUpload])

	const handleUploadStrengthChange = useCallback(
		(next: number) => {
			uploadStrengthRef.current = next
			setUploadStrength(next)
			if (rekeyTimerRef.current) clearTimeout(rekeyTimerRef.current)
			rekeyTimerRef.current = setTimeout(rekeyUpload, UPLOAD_REKEY_DEBOUNCE_MS)
		},
		[rekeyUpload]
	)

	const handleUploadInkChange = useCallback(
		(next: InkMode) => {
			uploadInkRef.current = next
			setUploadInk(next)
			if (rekeyTimerRef.current) clearTimeout(rekeyTimerRef.current)
			rekeyUpload()
		},
		[rekeyUpload]
	)

	const handleKeepOriginalChange = useCallback(
		(keepOriginal: boolean) => {
			const original = originalUploadRef.current
			if (!original) return
			keepOriginalUploadRef.current = keepOriginal
			setKeepOriginalUpload(keepOriginal)
			commitUpload(processedUploadRef.current, original, keepOriginal)
		},
		[commitUpload]
	)

	const handleTabChange = useCallback(
		(tab: string) => {
			const nextTab = tab as SignatureTab
			// Assigned ahead of the state update so the timeout below reads the tab
			// being entered rather than the one being left.
			activeTabRef.current = nextTab
			useDefaultInDrawRef.current = false
			setChosenTab(nextTab)
			setUseDefaultInDraw(false)
			// After the panel has swapped, so the canvas being measured is the one
			// now mounted.
			setTimeout(() => checkHasSignature(), 0)
		},
		[checkHasSignature]
	)

	/** CSS box the current bitmap was drawn into, for aspect-correct restores. */
	const cssSizeRef = useRef<{ width: number; height: number } | null>(null)

	/**
	 * Sizes the pixel buffer to the element's measured box.
	 *
	 * Replaces a fixed 500x200 buffer on an element that is `w-full` and 200px
	 * tall. Whenever the box was not 500px wide the browser stretched the
	 * buffer to fit, so every stroke was stored distorted by the ratio between
	 * the two — 1.4x in a wide dialog, 0.72x on a phone.
	 *
	 * Resizing a canvas clears it, so the current drawing is captured and
	 * redrawn. Without that, opening the dialog, drawing, and rotating the
	 * phone would silently wipe the signature.
	 */
	const resizeCanvas = useCallback(() => {
		const canvas = canvasRef.current
		if (!canvas) return

		const rect = canvas.getBoundingClientRect()
		const size = computeCanvasBackingSize({
			cssWidth: rect.width,
			cssHeight: rect.height,
			devicePixelRatio: typeof window === "undefined" ? 1 : window.devicePixelRatio,
		})

		// Measured before layout settled; the next observation will carry a
		// usable box.
		if (!size) return
		if (canvas.width === size.width && canvas.height === size.height) return

		// On a remount the element is new and blank, so the live bitmap has
		// nothing worth keeping — the remembered copy is what should come back.
		const live = canvas.width > 0 && canvas.height > 0 ? canvas.toDataURL() : null
		const previous = canvasHasInk(canvas) ? live : savedDrawingRef.current
		const previousBox = cssSizeRef.current

		canvas.width = size.width
		canvas.height = size.height
		cssSizeRef.current = { width: rect.width, height: rect.height }

		const context = canvas.getContext("2d")
		if (!context) return

		// So that every drawing coordinate above is a CSS pixel, and a 2px line
		// is 2px on screen at any pixel ratio.
		context.setTransform(size.ratio, 0, 0, size.ratio, 0, 0)
		context.globalCompositeOperation = "source-over"
		context.lineCap = "round"
		context.lineJoin = "round"

		if (previous && previousBox) {
			const image = new Image()
			image.onload = () => {
				// Scaled to fit rather than stretched to fill: the whole point of
				// this change is that a signature keeps its shape, and redrawing it
				// into a box of a different aspect ratio would distort it exactly
				// the way the fixed buffer used to.
				const restoreScale = Math.min(
					rect.width / previousBox.width,
					rect.height / previousBox.height
				)
				context.drawImage(
					image,
					0,
					0,
					previousBox.width * restoreScale,
					previousBox.height * restoreScale
				)
			}
			image.src = previous
		}
	}, [])

	const resizeCanvasRef = useRef(resizeCanvas)
	useEffect(() => {
		resizeCanvasRef.current = resizeCanvas
	}, [resizeCanvas])

	/**
	 * Attached as a ref callback rather than an effect with `[]` deps.
	 *
	 * The inactive tab's panel is unmounted, so when the pad opens on the
	 * saved-signature tab the canvas does not exist yet. A one-shot effect saw
	 * a null ref, returned, and never ran again — leaving the buffer at the
	 * browser default of 300x150 once the Draw tab finally mounted.
	 */
	const observerRef = useRef<ResizeObserver | null>(null)
	const attachCanvas = useCallback((node: HTMLCanvasElement | null) => {
		canvasRef.current = node
		observerRef.current?.disconnect()
		observerRef.current = null

		if (!node) return

		resizeCanvasRef.current()

		if (typeof ResizeObserver === "undefined") return
		observerRef.current = new ResizeObserver(() => resizeCanvasRef.current())
		observerRef.current.observe(node)
	}, [])

	useEffect(() => () => observerRef.current?.disconnect(), [])

	/**
	 * Whether to offer "save as default".
	 *
	 * Derived from state only — the mark itself is read at click time, because
	 * reading the canvas during render is not a pure render and the compiler is
	 * entitled to skip it. Narrow on purpose: only a drawn or uploaded mark is
	 * new, so a reused default and a typed name are never offered.
	 */
	const canSaveAsDefault =
		Boolean(onSaveAsDefault) &&
		((activeTab === "draw" && hasSignature && !useDefaultInDraw) ||
			(activeTab === "upload" && uploadedImage !== null))

	const handleSaveAsDefault = useCallback(() => {
		const value = readSignatureData()
		// An identical redraw is not worth a write, and an empty canvas is not a
		// signature.
		if (!value || value === defaultSignature) return
		onSaveAsDefault?.(value)
	}, [readSignatureData, defaultSignature, onSaveAsDefault])

	return (
		<div className={className}>
			<Tabs value={activeTab} onValueChange={value => handleTabChange(String(value))}>
				<TabsList
					variant="muted"
					className="grid h-auto w-full min-w-0 grid-cols-4 gap-0.5 [&_button]:h-10 [&_button]:min-w-0 [&_button]:shrink [&_button]:overflow-hidden [&_button]:px-1 sm:[&_button]:h-9 sm:[&_button]:px-2"
				>
					<TabsTrigger
						value="draw"
						className="flex min-w-0 items-center justify-center gap-1.5 text-xs sm:text-sm"
					>
						<PenTool className="size-3.5 shrink-0" />
						<span className="truncate" title="Draw signature">Draw</span>
					</TabsTrigger>
					<TabsTrigger
						value="type"
						className="flex min-w-0 items-center justify-center gap-1.5 text-xs sm:text-sm"
					>
						<Type className="size-3.5 shrink-0" />
						<span className="truncate" title="Type signature">Type</span>
					</TabsTrigger>
					<TabsTrigger
						value="upload"
						className="flex min-w-0 items-center justify-center gap-1.5 text-xs sm:text-sm"
					>
						<Upload className="size-3.5 shrink-0" />
						<span className="truncate" title="Upload signature">Upload</span>
					</TabsTrigger>
					<TabsTrigger
						value="default"
						className="flex min-w-0 items-center justify-center gap-1.5 text-xs sm:text-sm"
					>
						<User className="size-3.5 shrink-0" />
						<span className="truncate" title="Use saved signature">Default</span>
					</TabsTrigger>
				</TabsList>

				{/* Quiet panels — no nested card chrome inside the signing dialog. */}
				<TabsContent value="draw" className="mt-3 space-y-3">
					<div className="bg-background overflow-hidden rounded-xl border">
						<canvas
							ref={attachCanvas}
							className="bg-background block h-[160px] w-full cursor-crosshair sm:h-[200px] dark:bg-gray-100"
							onMouseDown={startDrawing}
							onMouseUp={stopDrawing}
							onMouseMove={draw}
							onMouseLeave={stopDrawing}
							onTouchStart={startDrawing}
							onTouchEnd={stopDrawing}
							onTouchMove={draw}
							style={{ maxWidth: "100%", touchAction: "none" }}
						/>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						{defaultSignature ? (
							<Button
								type="button"
								variant="outline"
								size="sm"
								onClick={() => {
									clearCanvas()
									useDefaultInDrawRef.current = true
									setUseDefaultInDraw(true)
									notify(true)
								}}
								className="h-10 gap-1 sm:h-8"
							>
								<User className="size-3" />
								Use default
							</Button>
						) : null}
						{canSaveAsDefault ? (
							<Button
								type="button"
								variant="outline"
								size="sm"
								onClick={handleSaveAsDefault}
								className="h-10 gap-1 sm:h-8"
							>
								<Save className="size-3" />
								Save as default
							</Button>
						) : null}
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => {
								clearCanvas()
								useDefaultInDrawRef.current = false
								setUseDefaultInDraw(false)
								notify(false)
							}}
							className="ml-auto h-10 gap-1 sm:h-8"
						>
							<RotateCcw className="size-3" />
							Clear
						</Button>
					</div>
				</TabsContent>

				<TabsContent value="type" className="mt-3 space-y-3">
					<Label htmlFor="signature-text" className="text-sm font-medium">
						Type your signature
					</Label>
					<Input
						id="signature-text"
						value={signatureText}
						onChange={event => handleTextChange(event.target.value)}
						placeholder="Type your full name"
						className="h-11 font-serif text-lg"
					/>
					{signatureText ? (
						<div className="bg-muted/40 rounded-xl border px-3 py-5 text-center">
							<p className="text-foreground font-serif text-2xl font-semibold">{signatureText}</p>
						</div>
					) : null}
				</TabsContent>

				<TabsContent value="upload" className="mt-3 space-y-3">
					<Label htmlFor="signature-upload" className="text-sm font-medium">
						Upload signature image
					</Label>
					<Input
						id="signature-upload"
						type="file"
						accept="image/png,image/jpeg"
						onChange={handleFileUpload}
						disabled={uploadBusy}
						className="h-11 cursor-pointer"
					/>
					<p className="text-muted-foreground text-xs">
						PNG or JPG, up to 5 MB. Photograph on plain paper in even light. The background is
						removed automatically; you can adjust it or keep the original.
					</p>
					{uploadBusy ? (
						<p className="text-muted-foreground text-sm">Removing background…</p>
					) : null}
					{uploadedImage ? (
						<div className="space-y-3 rounded-xl border p-3">
							<div
								className="flex justify-center rounded-lg p-2"
								style={{
									backgroundColor: "#f4f4f5",
									backgroundImage:
										"linear-gradient(45deg,#d4d4d8 25%,transparent 25%),linear-gradient(-45deg,#d4d4d8 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#d4d4d8 75%),linear-gradient(-45deg,transparent 75%,#d4d4d8 75%)",
									backgroundSize: "16px 16px",
									backgroundPosition: "0 0,0 8px,8px -8px,-8px 0",
								}}
							>
								<img
									src={uploadedImage}
									alt={
										keepOriginalUpload
											? "Original signature upload"
											: "Signature with background removed"
									}
									className="h-auto max-h-[160px] w-auto max-w-full object-contain"
								/>
							</div>
							<div className="space-y-2">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<span className="text-xs font-medium" id="signature-ink-label">
										Ink colour
									</span>
									<Button
										type="button"
										variant={keepOriginalUpload ? "default" : "outline"}
										size="sm"
										onClick={() => handleKeepOriginalChange(!keepOriginalUpload)}
										className="h-10 sm:h-8"
									>
										{keepOriginalUpload ? "Using original" : "Keep original"}
									</Button>
								</div>
								<div role="group" aria-labelledby="signature-ink-label" className="grid grid-cols-3 gap-2">
									{INK_CHOICES.map(choice => (
										<Button
											key={choice.value}
											type="button"
											size="sm"
											variant={uploadInk === choice.value ? "default" : "outline"}
											aria-pressed={uploadInk === choice.value}
											disabled={keepOriginalUpload}
											onClick={() => handleUploadInkChange(choice.value)}
											className="h-10 sm:h-8"
										>
											{choice.label}
										</Button>
									))}
								</div>
								<Label htmlFor="signature-bg-sensitivity" className="text-xs">
									Background removal
								</Label>
								<input
									id="signature-bg-sensitivity"
									type="range"
									min={MIN_REMOVAL_STRENGTH}
									max={MAX_REMOVAL_STRENGTH}
									step={1}
									value={uploadStrength}
									disabled={keepOriginalUpload || uploadIsTransparent}
									onChange={event => handleUploadStrengthChange(Number(event.target.value))}
									className="h-10 w-full min-w-0 accent-current"
									aria-valuemin={MIN_REMOVAL_STRENGTH}
									aria-valuemax={MAX_REMOVAL_STRENGTH}
									aria-valuenow={uploadStrength}
									aria-label="Background removal sensitivity"
								/>
								<div className="text-muted-foreground flex justify-between text-xs">
									<span>Less</span>
									<span>More</span>
								</div>
								{uploadIsTransparent ? (
									<p className="text-muted-foreground text-xs">
										This image already has a transparent background, so only the ink colour applies.
									</p>
								) : null}
								{!hasProcessedUpload && !keepOriginalUpload ? (
									<p className="text-muted-foreground text-xs">
										No ink could be isolated at this setting. Keep the original, or try a
										different sensitivity.
									</p>
								) : null}
							</div>
							{canSaveAsDefault ? (
								<div className="flex justify-center">
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={handleSaveAsDefault}
										className="h-10 gap-1 sm:h-8"
									>
										<Save className="size-3" />
										Save as default
									</Button>
								</div>
							) : null}
						</div>
					) : null}
				</TabsContent>

				<TabsContent value="default" className="mt-3 space-y-3">
					{defaultSignature ? (
						<>
							<div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
								<div className="flex justify-center">
									<img
										src={defaultSignature}
										alt="Default signature"
										className="max-h-28 max-w-full object-contain"
									/>
								</div>
								<p className="mt-2 text-center text-sm font-medium text-emerald-600 dark:text-emerald-400">
									Default signature selected
								</p>
							</div>
						</>
					) : savedTypedText ? (
						<div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
							<div className="bg-muted/40 rounded-lg px-3 py-5 text-center">
								<p className="text-foreground font-serif text-2xl font-semibold">{savedTypedText}</p>
							</div>
							<p className="mt-2 text-center text-sm font-medium text-emerald-600 dark:text-emerald-400">
								Default signature selected
							</p>
						</div>
					) : isLoadingDefaultSignature ? (
						<div className="text-muted-foreground py-10 text-center">
							<div className="border-primary mx-auto mb-3 size-8 animate-spin rounded-full border-b-2" />
							<p className="text-sm font-medium">Loading default signature…</p>
						</div>
					) : (
						<div className="text-muted-foreground py-10 text-center">
							<User className="text-muted-foreground/40 mx-auto mb-3 size-10" />
							<p className="mb-1 text-sm font-medium">No default signature</p>
							<p className="text-xs">Set one in your profile.</p>
						</div>
					)}
				</TabsContent>
			</Tabs>
		</div>
	)
}
