"use client"

import { Fragment, useCallback, useEffect, useRef, useState } from "react"
import { AtSign, Calendar, Minus, PenLine, Plus, Type, User } from "lucide-react"

import { Document } from "@repo/signing-ui/pdf"

import { cn } from "./cn.js"
import { clampDocumentZoom, DOCUMENT_ZOOM_MAX, DOCUMENT_ZOOM_MIN } from "./document-zoom.js"
import { rotatedContentStyle, type FieldRotation } from "./field-rotation.js"
import { AUTO_FIT_MOBILE_BREAKPOINT, computeFitScale, defaultFitScale } from "./fit-scale.js"
import { DEFAULT_PDF_WORKER_SRC } from "./pdf-worker.js"
import { PdfZoomPageLayers } from "./pdf-zoom-page-layers.js"
import { effectiveSignatureRotation, useSignatureAutoRotations } from "./signature-auto-rotation.js"
import { Button, Card, CardContent } from "./ui.js"
import { useIsMobile } from "./use-mobile.js"
import { usePdfZoomRaster } from "./use-pdf-zoom-raster.js"

const ZOOM_STEP = 0.1

/**
 * A placed signature fits INSIDE its field: the whole image is visible, its aspect ratio kept,
 * centred, with empty space at the sides rather than a crop. mergeSignatures draws the sealed
 * PDF the same way (containFit). The wrapper around it is given the field's full size, because
 * percentage sizes only resolve against a definite parent. Overflow is clipped by the field box
 * so a mark that would spill is visibly cut off at the border.
 */
const SIGNATURE_IMAGE_FIT_STYLE: React.CSSProperties = {
	width: "100%",
	height: "100%",
	minWidth: 0,
	minHeight: 0,
	objectFit: "contain",
	objectPosition: "center",
}

function isMarkImage(value: string | undefined): value is string {
	return Boolean(value?.startsWith("data:image"))
}

/**
 * The image drawn in a signature or initials field: a live preview, a saved mark,
 * or an unsigned sample (plotting preview) — in that order.
 */
function signatureImageSrc(field: FieldOverlay, currentFieldId?: string): string | undefined {
	if (field.type !== "SIGNATURE" && field.type !== "INITIAL") return undefined
	if (field.id === currentFieldId && isMarkImage(field.previewValue)) return field.previewValue
	if (field.signed && isMarkImage(field.signatureValue)) return field.signatureValue
	if (!field.signed && isMarkImage(field.previewValue)) return field.previewValue
	return undefined
}

export interface FieldOverlay {
	id: string
	type: string
	label: string
	position: {
		x: number
		y: number
		pageNumber: number
	}
	size: {
		width: number
		height: number
	}
	signed: boolean
	signatureValue?: string
	previewValue?: string
	/** AD4: the box stays put; its content (label, signature, preview) is turned this far clockwise. */
	rotation?: FieldRotation
	/**
	 * False renders the field display-only even when `onFieldClick` is wired —
	 * another signer's field, shown so their collected ink is visible but
	 * never offered as a tap target. Absent means interactive.
	 */
	interactive?: boolean
	/**
	 * The owner's palette colour — the same one the editor drew this field in,
	 * so plotting and signing agree about who is who. Absent falls back to the
	 * amber "to do" hue. A signed field stays green regardless: done is a
	 * status, not an identity.
	 */
	color?: string
	/**
	 * Draws the box in the owner colour with a heavier outline, so a signer can
	 * see every field a batch action is about to touch (QUA-620).
	 */
	highlighted?: boolean
	/**
	 * Offers a rotate control on the box when `onFieldRotate` is wired: the
	 * signer's own mark, turned 90° clockwise per press (AD4). Absent means
	 * no control.
	 */
	rotatable?: boolean
	/**
	 * Another party's field that is not signed yet: drawn as a gray dashed
	 * placeholder and never a tap target, so a signer sees where everyone
	 * signs without mistaking it for one of their own.
	 */
	muted?: boolean
	/**
	 * Read-only preview of the finished page: a signed field draws only its ink,
	 * with no box, tint or shadow, the way the sealed document shows it.
	 */
	inkOnly?: boolean
}

export interface PdfViewerWithOverlayProps {
	/**
	 * The document source handed straight to react-pdf.
	 *
	 * This component never fetches or signs a URL — it is given one. Signed
	 * URLs come from a backend endpoint and are latched by
	 * `useStableDocumentUrl` so a refetch cannot change the string and make
	 * react-pdf re-download the file.
	 */
	fileUrl: string
	fields: FieldOverlay[]
	currentFieldId?: string
	className?: string
	/**
	 * `"page"` fits the whole page in view; `"width"` fills the available width
	 * and lets the page run off the bottom.
	 *
	 * On a narrow screen the width is always the binding constraint, so fitting
	 * the page leaves the document far too small to read — a taller container
	 * does not help, because `scaleY` was never what limited it.
	 */
	fitMode?: "page" | "width"
	/**
	 * Renders without the surrounding cards and fills its parent, for the
	 * full-screen mobile view.
	 */
	bare?: boolean
	/**
	 * Makes unsigned field boxes tappable. Without it the overlays are inert,
	 * and their `title` tooltip never fires on touch, so on a phone the
	 * document is unusable as a way in to signing.
	 */
	onFieldClick?: (fieldId: string) => void
	/**
	 * Draws a small ↻ control on every field marked `rotatable`. The host
	 * persists the next 90° step and passes the field back with its new
	 * `rotation`; the viewer only asks.
	 */
	onFieldRotate?: (fieldId: string) => void
	/**
	 * Called when react-pdf cannot load the document.
	 *
	 * The error UI used to offer a full page reload, which throws away all
	 * unsaved state for what is usually an expired signed URL. Handing the
	 * error up lets the owner of the URL re-sign it instead.
	 */
	onLoadError?: (error: Error) => void
	/**
	 * pdf.js worker URL. Defaults to {@link DEFAULT_PDF_WORKER_SRC}, a file
	 * the host serves from its own origin.
	 */
	workerSrc?: string
}

export function PdfViewerWithOverlay({
	fileUrl,
	fields,
	currentFieldId,
	className,
	// Width, not page: pages render stacked in one scroll, so vertical space
	// is free — fitting the page HEIGHT into the viewport shrank the document
	// to suit a dimension nobody is short of, leaving it tiny between wide
	// margins.
	fitMode = "width",
	bare = false,
	onFieldClick,
	onFieldRotate,
	onLoadError,
	workerSrc = DEFAULT_PDF_WORKER_SRC,
}: PdfViewerWithOverlayProps) {
	const pdfContainerRef = useRef<HTMLDivElement>(null)
	const [numPages, setNumPages] = useState(0)
	const isMobile = useIsMobile()
	// The default zoom follows the placement editor's breakpoint, not the 768
	// layout one, so both open at the same scale.
	const fitAsMobile = useIsMobile(AUTO_FIT_MOBILE_BREAKPOINT)
	const [pageIntrinsics, setPageIntrinsics] = useState<
		Record<number, { width: number; height: number }>
	>({})
	const {
		visualScale: scale,
		liveRatio,
		frontLayer,
		scaleA,
		scaleB,
		setVisualScale,
		commitFit,
		onBackBufferRenderSuccess,
	} = usePdfZoomRaster({
		containerRef: pdfContainerRef,
		pageCount: Math.max(numPages, 1),
	})

	/**
	 * Each rendered field box, by field id.
	 *
	 * Every page is on screen at once, so the field the signer is working on may
	 * be several pages down. Paging used to make that unreachable in a different
	 * way — the highlight was simply drawn on a page nobody was looking at — so
	 * the registry is what lets the current field bring itself into view.
	 */
	const fieldNodesRef = useRef(new Map<string, HTMLDivElement>())

	// Dimensions live in refs rather than state: they are inputs to the fit
	// calculation, not things the render reads, and storing them in state made
	// every ResizeObserver tick a re-render.
	const containerDimensionsRef = useRef({ width: 0, height: 0 })
	const pdfDimensionsRef = useRef({ width: 0, height: 0 })

	// Nudges a render when a measurement changes something the UI shows.
	const [, forceUpdate] = useState(0)
	const triggerUpdate = useCallback(() => forceUpdate(previous => previous + 1), [])

	// Vertical signature images are drawn turned 90° counter-clockwise inside horizontal
	// plotted signature fields, matching the sealed PDF (shared signature-orientation rule).
	const autoRotations = useSignatureAutoRotations(fields, field =>
		signatureImageSrc(field as FieldOverlay, currentFieldId)
	)
	const contentRotation = (field: FieldOverlay): FieldRotation =>
		effectiveSignatureRotation(field.rotation ?? 0, autoRotations.get(field.id) ?? 0)

	const applyAutoFit = useCallback(() => {
		const containerDimensions = containerDimensionsRef.current
		const pdfDimensions = pdfDimensionsRef.current

		if (containerDimensions.width === 0 || pdfDimensions.width === 0) {
			return
		}

		// Match the bare/card gutters below so fit-width leaves breathing room
		// instead of parking page 1 flush against the shell edge.
		const containerPadding = isMobile ? 24 : 32

		const fitScale = computeFitScale({
			fitMode,
			available: {
				width: containerDimensions.width - containerPadding,
				height: containerDimensions.height - containerPadding,
			},
			page: pdfDimensions,
		})

		if (fitScale !== null) {
			commitFit(defaultFitScale(fitScale, fitAsMobile))
		}
	}, [isMobile, fitAsMobile, fitMode, commitFit])

	useEffect(() => {
		const timer = setTimeout(() => applyAutoFit(), 100)
		return () => clearTimeout(timer)
	}, [applyAutoFit])

	/** The "Fit Page" button. Same calculation as the automatic fit. */
	const fitToPage = useCallback(() => applyAutoFit(), [applyAutoFit])

	const handleZoomIn = useCallback(() => {
		setVisualScale(clampDocumentZoom(scale + ZOOM_STEP))
	}, [scale, setVisualScale])

	const handleZoomOut = useCallback(() => {
		setVisualScale(clampDocumentZoom(scale - ZOOM_STEP))
	}, [scale, setVisualScale])

	// The observer is set up once; this keeps it calling the current fit without
	// tearing down and re-observing whenever the callback identity changes.
	const applyAutoFitRef = useRef(applyAutoFit)
	useEffect(() => {
		applyAutoFitRef.current = applyAutoFit
	}, [applyAutoFit])

	useEffect(() => {
		const container = pdfContainerRef.current
		if (!container) {
			return
		}

		const resizeObserver = new ResizeObserver(entries => {
			for (const entry of entries) {
				const next = {
					width: entry.contentRect.width,
					height: entry.contentRect.height,
				}
				const previous = containerDimensionsRef.current

				// A 20px threshold: mobile browsers resize the viewport by a few
				// pixels as the URL bar collapses, and refitting on every one of
				// those made the document jitter while scrolling.
				if (
					Math.abs(previous.width - next.width) > 20 ||
					Math.abs(previous.height - next.height) > 20
				) {
					containerDimensionsRef.current = next

					// Refit, not just re-render. Previously this only bumped a
					// counter, so a rotation or a layout change resized the box
					// and left the document at its old scale.
					applyAutoFitRef.current()
					triggerUpdate()
				}
			}
		})

		resizeObserver.observe(container)
		return () => resizeObserver.disconnect()
	}, [triggerUpdate])

	const onDocumentLoadSuccess = useCallback(({ numPages: pageCount }: { numPages: number }) => {
		setNumPages(pageCount)
	}, [])

	const onDocumentLoadError = useCallback(
		(error: Error) => {
			onLoadError?.(error)
		},
		[onLoadError]
	)

	const rememberPageIntrinsic = useCallback(
		(
			pageNumber: number,
			page: { width: number; height: number; originalWidth?: number; originalHeight?: number }
		) => {
			const width = page.originalWidth ?? page.width
			const height = page.originalHeight ?? page.height
			setPageIntrinsics(prev => {
				const existing = prev[pageNumber]
				if (existing && existing.width === width && existing.height === height) return prev
				return { ...prev, [pageNumber]: { width, height } }
			})
			if (pageNumber !== 1) return
			// Fit uses page 1's unscaled size. `width`/`height` are rendered dims.
			const previous = pdfDimensionsRef.current

			if (previous.width !== width || previous.height !== height) {
				pdfDimensionsRef.current = { width, height }
				// Fit now the page size is finally known: it arrives asynchronously,
				// usually after the initial attempt has already given up, which left
				// the document at scale 1 — a 595pt page inside a 390px phone.
				applyAutoFitRef.current()
				triggerUpdate()
			}
		},
		[triggerUpdate]
	)

	/**
	 * Brings the current field into view instead of switching pages to it.
	 *
	 * `numPages` is a dependency because the pages mount asynchronously: when the
	 * signer resumes on a field that sits on page four, the id is already set
	 * before react-pdf has reported a page count, so the first attempt finds
	 * nothing to scroll to.
	 *
	 * `scrollIntoView` is called optionally — jsdom does not implement it, and a
	 * missing scroll must not take the overlay down with it.
	 */
	useEffect(() => {
		if (!currentFieldId) {
			return
		}

		fieldNodesRef.current.get(currentFieldId)?.scrollIntoView?.({
			behavior: "smooth",
			block: "center",
		})
	}, [currentFieldId, numPages])

	const getFieldStyle = (field: FieldOverlay): React.CSSProperties => {
		const baseStyle: React.CSSProperties = {
			position: "absolute",
			left: `${field.position.x * scale}px`,
			top: `${field.position.y * scale}px`,
			width: `${field.size.width * scale}px`,
			height: `${field.size.height * scale}px`,
			border: "2px solid",
			borderRadius: "6px",
			display: "flex",
			alignItems: "center",
			justifyContent: "center",
			// No floor: the label has to fit the box it is in. A fixed minimum
			// overflowed a box only ~19px tall at phone scale, so the text spilled
			// across the page.
			fontSize: `${Math.min(field.size.height * scale * 0.4, 14)}px`,
			lineHeight: 1.1,
			// Clip rather than let a long label escape its own outline.
			overflow: "hidden",
			fontWeight: 500,
			pointerEvents: "none",
			zIndex: 10,
			boxShadow: "0 2px 4px rgba(0, 0, 0, 0.1)",
			transition: "all 0.2s ease-in-out",
		}

		if (field.muted) {
			return {
				...baseStyle,
				border: "2px dashed",
				borderColor: "#9ca3af",
				backgroundColor: "rgba(156, 163, 175, 0.12)",
				color: "#6b7280",
				boxShadow: "none",
			}
		}

		if (field.inkOnly && field.signed) {
			return {
				...baseStyle,
				border: "none",
				backgroundColor: "transparent",
				boxShadow: "none",
				overflow: "visible",
			}
		}

		if (field.id === currentFieldId) {
			const hue = field.color ?? "#3b82f6"
			return {
				...baseStyle,
				borderColor: hue,
				backgroundColor: `${hue}26`,
				color: hue,
				animation: "pdf-overlay-pulse 2s infinite",
				boxShadow: `0 4px 8px ${hue}4d, 0 0 0 2px ${hue}33`,
			}
		}

		if (field.highlighted && !field.signed) {
			const hue = field.color ?? "#2563eb"
			return {
				...baseStyle,
				border: "3px solid",
				borderColor: hue,
				backgroundColor: `${hue}33`,
				color: hue,
				boxShadow: `0 0 0 3px ${hue}55`,
			}
		}

		if (field.signed) {
			return {
				...baseStyle,
				borderColor: "#10b981",
				backgroundColor: "rgba(16, 185, 129, 0.15)",
				color: "#065f46",
				boxShadow: "0 2px 4px rgba(16, 185, 129, 0.2)",
			}
		}

		if (field.color) {
			// The owner's colour, as the editor drew it: the signer sees the
			// same pink box they were shown while it was being placed.
			return {
				...baseStyle,
				borderColor: field.color,
				backgroundColor: `${field.color}26`,
				color: field.color,
				boxShadow: `0 2px 4px ${field.color}33`,
			}
		}

		return {
			...baseStyle,
			borderColor: "#f59e0b",
			backgroundColor: "rgba(245, 158, 11, 0.15)",
			color: "#92400e",
			boxShadow: "0 2px 4px rgba(245, 158, 11, 0.2)",
		}
	}

	const getFieldContent = (field: FieldOverlay) => {
		const asBoldInitials = (value: string) =>
			field.type === "INITIAL" ? (
				<span style={{ fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase" }}>
					{value}
				</span>
			) : (
				value
			)

		const imageSrc = signatureImageSrc(field, currentFieldId)
		if (imageSrc) {
			const isPreview = !field.signed || field.id === currentFieldId
			return (
				<img
					src={imageSrc}
					alt={
						field.type === "INITIAL"
							? isPreview
								? "Initials preview"
								: "Initials"
							: isPreview
								? "Signature preview"
								: "Signature"
					}
					style={SIGNATURE_IMAGE_FIT_STYLE}
				/>
			)
		}

		if (field.id === currentFieldId && field.previewValue) {
			return asBoldInitials(field.previewValue)
		}

		if (field.signed && field.signatureValue) {
			return asBoldInitials(field.signatureValue)
		}

		return field.label
	}

	// Lucide glyphs, not emoji: an emoji's rendering is the platform's to
	// decide, so the box looked different on every OS and clashed with the
	// field's recipient colour. An SVG inherits currentColor and scales with
	// the computed font size like the label beside it.
	const getFieldIcon = (type: string) => {
		const iconProps = { "size": "1em" as const, "aria-hidden": true as const }
		switch (type) {
			case "SIGNATURE":
				return <PenLine {...iconProps} />
			case "NAME":
				return <User {...iconProps} />
			case "DATE":
				return <Calendar {...iconProps} />
			case "EMAIL":
				return <AtSign {...iconProps} />
			default:
				return <Type {...iconProps} />
		}
	}

	// In bare mode the surrounding Card is dropped and the viewer fills whatever
	// box its parent gives it, so the full-screen layout owns the sizing.
	const Shell = bare ? BareShell : CardShell

	return (
		<div
			className={cn(
				bare ? "flex h-full w-full flex-col" : "flex w-full flex-col space-y-6",
				className
			)}
		>
			<Shell>
				<div
					ref={pdfContainerRef}
					className={cn(
						"bg-muted/10 relative",
						bare
							? // Scrollable in both axes: zooming in previously clipped
								// the page on mobile with no way to reach the rest.
								// scroll-pt keeps scrollIntoView from burying page-1 under
								// the header after focusing the first field.
								"h-full w-full scroll-pb-8 scroll-pt-1 overflow-auto overscroll-contain"
							: // `items-start`, and scrollable at every width: the pages
								// run down one scroll now, so centring them vertically
								// would park the stack's middle in view, and
								// `overflow-hidden` on a phone would hide every page but
								// the first with no way to reach them.
								"flex items-start justify-center overflow-auto"
					)}
					style={
						bare
							? undefined
							: {
									height: "auto",
									minHeight: isMobile ? "50vh" : "60vh",
									maxHeight: isMobile ? "80vh" : "85vh",
								}
					}
				>
					<div
						className={
							bare
								? // Tight top gutter so page-1 sits under the mobile header;
									// side/bottom keep page edges off the shell chrome.
									"flex min-h-full w-full items-start justify-center px-3 pb-4 pt-1"
								: "flex w-full items-start justify-center p-2 sm:p-4"
						}
					>
						<Document
							file={fileUrl}
							workerSrc={workerSrc}
							onLoadSuccess={onDocumentLoadSuccess}
							onLoadError={onDocumentLoadError}
							loading={
								<div className="bg-muted/20 flex h-full w-full items-center justify-center rounded-xl">
									<div className="space-y-4 text-center">
										<div className="border-muted border-t-primary mx-auto size-12 animate-spin rounded-full border-4" />
										<div className="space-y-2">
											<p className="text-foreground text-lg font-medium">Loading PDF...</p>
											<p className="text-muted-foreground text-sm">
												Please wait while we prepare your document
											</p>
										</div>
									</div>
								</div>
							}
							error={
								<div className="flex h-full w-full items-center justify-center">
									<Card className="border-destructive/50 bg-destructive/10 border-2 border-dashed">
										<CardContent className="p-8 text-center">
											<div className="bg-destructive/20 mx-auto mb-4 flex size-12 items-center justify-center rounded-full">
												<svg
													className="text-destructive size-6"
													fill="none"
													viewBox="0 0 24 24"
													stroke="currentColor"
													aria-hidden
												>
													<path
														strokeLinecap="round"
														strokeLinejoin="round"
														strokeWidth={2}
														d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 18.5c-.77.833.192 2.5 1.732 2.5z"
													/>
												</svg>
											</div>
											<div className="space-y-2">
												<p className="text-destructive text-lg font-semibold">Error loading PDF</p>
												<p className="text-muted-foreground text-sm">
													The document could not be loaded. Its download link may have expired.
												</p>
											</div>
										</CardContent>
									</Card>
								</div>
							}
							className="flex w-full flex-col items-center gap-4"
						>
							{/* Every page, stacked, each one its own positioning context
							    carrying only its own field boxes. The per-field geometry
							    below is untouched by that: a field was always placed
							    against the page element it belongs to, and now there is
							    one of those per page rather than one that changed
							    identity underneath the overlays. */}
							{Array.from({ length: Math.max(numPages, 1) }, (_, index) => {
								const pageNumber = index + 1
								const pageFields = fields.filter(field => field.position.pageNumber === pageNumber)

								return (
									<PdfZoomPageLayers
										key={pageNumber}
										pageNumber={pageNumber}
										visualScale={scale}
										liveRatio={liveRatio}
										frontLayer={frontLayer}
										scaleA={scaleA}
										scaleB={scaleB}
										intrinsic={pageIntrinsics[pageNumber]}
										className="relative inline-block max-w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-md dark:border-white/10 dark:bg-white"
										containerRef={node => {
											if (node) {
												node.setAttribute("data-testid", `pdf-page-container-${pageNumber}`)
											}
										}}
										onIntrinsic={page => rememberPageIntrinsic(pageNumber, page)}
										onBackBufferRenderSuccess={onBackBufferRenderSuccess}
									>
										{/* The layer stays inert; individual boxes opt in, so a tap
										    on blank page area still scrolls rather than being
										    swallowed. */}
										<div className="pointer-events-none absolute inset-0">
											{pageFields.map(field => {
												const isTappable =
													Boolean(onFieldClick) &&
													!field.signed &&
													field.interactive !== false &&
													field.muted !== true
												const showsImage = Boolean(signatureImageSrc(field, currentFieldId))

												const canRotate = Boolean(onFieldRotate) && field.rotatable === true
												const rotatePx = Math.round(
													Math.min(
														26,
														Math.max(
															20,
															Math.min(field.size.width, field.size.height) * scale * 0.5
														)
													)
												)

												return (
													<Fragment key={field.id}>
														<div
															ref={node => {
																// Registered so the current field can scroll
																// itself into view across the whole stack.
																if (node) {
																	fieldNodesRef.current.set(field.id, node)
																} else {
																	fieldNodesRef.current.delete(field.id)
																}
															}}
															style={{
																...getFieldStyle(field),
																...(isTappable
																	? { pointerEvents: "auto" as const, cursor: "pointer" }
																	: {}),
															}}
															title={`${field.label} (${field.type})`}
															// A real button when tappable: keyboard reachable, and
															// announced as an action rather than decoration.
															role={isTappable ? "button" : undefined}
															tabIndex={isTappable ? 0 : undefined}
															aria-label={isTappable ? `Sign ${field.label}` : undefined}
															onClick={isTappable ? () => onFieldClick?.(field.id) : undefined}
															onKeyDown={
																isTappable
																	? event => {
																			if (event.key === "Enter" || event.key === " ") {
																				event.preventDefault()
																				onFieldClick?.(field.id)
																			}
																		}
																	: undefined
															}
														>
															<div
																className="w-full overflow-hidden whitespace-nowrap px-1 text-center"
																data-testid={`signing-field-content-${field.id}`}
																data-rotation={contentRotation(field)}
																data-auto-rotation={autoRotations.get(field.id) ?? 0}
																// Upright fields keep exactly the pre-AD4 layout (no
																// style at all); a rotated one lays its content out
																// across the box and turns it, so a sideways signature
																// previews the way the merged PDF will draw it.
																// A signature image always gets the box's full size (upright too), so the
																// <img> below can contain-fit it: aspect kept, centred, clipped to the box.
																style={
																	contentRotation(field) || showsImage
																		? {
																				...rotatedContentStyle(contentRotation(field), {
																					width: field.size.width * scale,
																					height: field.size.height * scale,
																				}),
																				display: "flex",
																				alignItems: "center",
																				justifyContent: "center",
																				...(showsImage ? { padding: 0 } : {}),
																			}
																		: undefined
																}
															>
																{showsImage ? (
																	getFieldContent(field)
																) : (
																	<>
																		{/* No text-xs here: it overrode the size computed
																	    from the box above and made the label spill. */}
																		<span className="mr-1 inline-flex shrink-0 items-center">
																			{getFieldIcon(field.type)}
																		</span>
																		<span className="truncate">{getFieldContent(field)}</span>
																	</>
																)}
															</div>
														</div>
														{canRotate ? (
															// A sibling rather than a child: the box itself can be a
															// role="button", and a button may not contain another.
															<button
																type="button"
																data-testid={`rotate-field-${field.id}`}
																className="absolute flex items-center justify-center rounded-full bg-slate-700 text-white shadow-md hover:bg-slate-800 focus-visible:outline-2"
																style={{
																	left: field.position.x * scale - rotatePx / 2,
																	top: field.position.y * scale - rotatePx / 2,
																	width: rotatePx,
																	height: rotatePx,
																	fontSize: Math.max(10, rotatePx * 0.5),
																	lineHeight: 1,
																	pointerEvents: "auto",
																	zIndex: 20,
																}}
																title={`Rotate 90° (now ${field.rotation ?? 0}°)`}
																aria-label={`Rotate ${field.label} 90 degrees clockwise`}
																onClick={event => {
																	event.stopPropagation()
																	onFieldRotate?.(field.id)
																}}
															>
																↻
															</button>
														) : null}
													</Fragment>
												)
											})}
										</div>

										{/* Which page this is. The pager used to answer that; a
										    continuous scroll has to say it on the page itself. */}
										{numPages > 1 && (
											<span className="bg-background/90 text-muted-foreground pointer-events-none absolute bottom-2 right-2 rounded-full border px-2 py-0.5 text-[11px] tabular-nums shadow-sm backdrop-blur-sm">
												Page {pageNumber}
											</span>
										)}
									</PdfZoomPageLayers>
								)
							})}
						</Document>
					</div>
				</div>

				{/* Document-first: zoom floats on the canvas. Progress lives in
				    the header/rail — no Field Status Legend card under the PDF. */}
				<div
					className={cn(
						"pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center",
						bare ? "" : "px-3"
					)}
				>
					<div className="bg-background/95 pointer-events-auto flex items-center gap-0.5 rounded-full border px-1.5 py-1 shadow-lg backdrop-blur">
						<span className="px-2.5 text-center text-xs font-medium tabular-nums">
							{numPages || 1} {(numPages || 1) === 1 ? "page" : "pages"}
						</span>
						<span className="bg-border mx-0.5 h-4 w-px" aria-hidden />
						<Button
							variant="ghost"
							size="icon"
							className={bare ? "size-11" : "size-8"}
							onClick={handleZoomOut}
							disabled={scale <= DOCUMENT_ZOOM_MIN}
							aria-label="Zoom out"
						>
							<Minus className={bare ? "size-5" : "size-4"} />
						</Button>
						<span className="min-w-[2.75rem] text-center text-xs font-medium tabular-nums">
							{Math.round(scale * 100)}%
						</span>
						<Button
							variant="ghost"
							size="icon"
							className={bare ? "size-11" : "size-8"}
							onClick={handleZoomIn}
							disabled={scale >= DOCUMENT_ZOOM_MAX}
							aria-label="Zoom in"
						>
							<Plus className={bare ? "size-5" : "size-4"} />
						</Button>
						<Button
							variant="ghost"
							size="sm"
							className={bare ? "h-11 px-3 text-xs" : "h-8 px-2.5 text-xs"}
							onClick={fitToPage}
						>
							Fit
						</Button>
					</div>
				</div>
			</Shell>

			<style>{`
				@keyframes pdf-overlay-pulse {
					0%,
					100% {
						opacity: 1;
						transform: scale(1);
					}
					50% {
						opacity: 0.8;
						transform: scale(1.02);
					}
				}
			`}</style>
		</div>
	)
}

/** Quiet well around the page stack — document-first, not a heavy framed card. */
function CardShell({ children }: { children: React.ReactNode }) {
	return (
		<div className="bg-muted/20 relative overflow-hidden rounded-2xl ring-1 ring-slate-200/80 dark:ring-white/[0.06]">
			{children}
		</div>
	)
}

/** Full-screen framing: no card, no padding, fills the parent. */
function BareShell({ children }: { children: React.ReactNode }) {
	return <div className="relative min-h-0 flex-1">{children}</div>
}

/** @deprecated Use {@link PdfViewerWithOverlay}. */
export const PDFViewerWithOverlay = PdfViewerWithOverlay

/** @deprecated Use {@link PdfViewerWithOverlayProps}. */
export type PDFViewerWithOverlayProps = PdfViewerWithOverlayProps
