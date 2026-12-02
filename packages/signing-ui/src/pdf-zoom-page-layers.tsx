"use client"

import type { CSSProperties, MouseEventHandler, ReactNode } from "react"

import { Page } from "@repo/signing-ui/pdf"

import type { PdfZoomLayerId } from "./use-pdf-zoom-raster.js"

type PageIntrinsic = { width: number; height: number }

type PageSizeLike = {
	originalWidth?: number
	originalHeight?: number
	width: number
	height: number
}

type PdfZoomPageLayersProps = {
	pageNumber: number
	visualScale: number
	liveRatio: number
	frontLayer: PdfZoomLayerId
	scaleA: number
	scaleB: number | null
	intrinsic?: PageIntrinsic
	className?: string
	style?: CSSProperties
	onIntrinsic?: (page: PageSizeLike) => void
	onBackBufferRenderSuccess: (layer: PdfZoomLayerId, pageNumber: number) => void
	/** Outer box ref — click / drag geometry is measured against this node. */
	containerRef?: (node: HTMLDivElement | null) => void
	onClick?: MouseEventHandler<HTMLDivElement>
	children?: ReactNode
}

/**
 * Dual-buffer page stack: front layer stays visible (CSS-scaled to visual);
 * back layer paints at the next raster scale invisibly, then swaps in.
 */
export function PdfZoomPageLayers({
	pageNumber,
	visualScale,
	liveRatio,
	frontLayer,
	scaleA,
	scaleB,
	intrinsic,
	className,
	style,
	onIntrinsic,
	onBackBufferRenderSuccess,
	containerRef,
	onClick,
	children,
}: PdfZoomPageLayersProps) {
	const boxStyle: CSSProperties = {
		...style,
		...(intrinsic
			? {
					width: intrinsic.width * visualScale,
					height: intrinsic.height * visualScale,
				}
			: null),
	}

	const layerStyle = (raster: number, isFront: boolean): CSSProperties => ({
		position: "absolute",
		top: 0,
		left: 0,
		zIndex: isFront ? 1 : 0,
		opacity: isFront ? 1 : 0,
		pointerEvents: isFront ? "auto" : "none",
		transformOrigin: "top left",
		width: intrinsic ? intrinsic.width * raster : undefined,
		height: intrinsic ? intrinsic.height * raster : undefined,
		transform: isFront ? `scale(${liveRatio})` : undefined,
	})

	return (
		<div ref={containerRef} className={className} style={boxStyle} onClick={onClick}>
			<div
				className="origin-top-left will-change-transform"
				style={layerStyle(scaleA, frontLayer === "A")}
				aria-hidden={frontLayer !== "A"}
			>
				<Page
					pageNumber={pageNumber}
					scale={scaleA}
					renderTextLayer={false}
					renderAnnotationLayer={false}
					className="block"
					onLoadSuccess={onIntrinsic}
					onRenderSuccess={() => onBackBufferRenderSuccess("A", pageNumber)}
				/>
			</div>
			{scaleB !== null ? (
				<div
					className="origin-top-left"
					style={layerStyle(scaleB, frontLayer === "B")}
					aria-hidden={frontLayer !== "B"}
				>
					<Page
						pageNumber={pageNumber}
						scale={scaleB}
						renderTextLayer={false}
						renderAnnotationLayer={false}
						className="block"
						onRenderSuccess={() => onBackBufferRenderSuccess("B", pageNumber)}
					/>
				</div>
			) : null}
			{/* Above PDF buffers; wrapper ignores hits so empty-page clicks place fields. */}
			{children ? (
				<div className="pointer-events-none absolute inset-0 z-[2] [&>*]:pointer-events-auto">
					{children}
				</div>
			) : null}
		</div>
	)
}
