"use client"

import * as React from "react"
import SignatureCanvas from "react-signature-canvas"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { normalizeEnbSignatureCanvas } from "@/features/appointments/lib/normalize-enb-signature-image"

export type EnbSignaturePadHandle = {
	getSignatureDataUrl: () => string | null
	clear: () => void
}

const PAD_BACKGROUND = "#000000"
/** Light ink on dark pad while drawing; export normalizes to black on white for storage. */
const PEN_COLOR = "#f8fafc"

export const EnbSignaturePad = React.forwardRef<
	EnbSignaturePadHandle,
	{
		disabled?: boolean
		className?: string
		padHeight?: number
		/** Bump when a parent dialog opens so the canvas sizes after layout. */
		layoutKey?: string | number | boolean | null
	}
>(function EnbSignaturePad({ disabled, className, padHeight = 140, layoutKey = null }, ref) {
	const padRef = React.useRef<SignatureCanvas | null>(null)
	const padInstanceKey = String(layoutKey ?? "default")

	const clearPad = React.useCallback(() => {
		padRef.current?.clear()
	}, [])

	React.useImperativeHandle(ref, () => ({
		getSignatureDataUrl: () => {
			const pad = padRef.current
			if (!pad || pad.isEmpty()) return null
			const normalized = normalizeEnbSignatureCanvas(pad.getCanvas())
			return normalized && normalized.length > 32 ? normalized : null
		},
		clear: clearPad,
	}))

	return (
		<div className={cn("space-y-2", className)}>
			<p className="text-muted-foreground text-sm">Draw your signature below</p>
			<div
				className={cn(
					"border-border w-full overflow-hidden rounded-md border bg-black",
					disabled && "pointer-events-none opacity-60"
				)}
				style={{ height: padHeight, backgroundColor: PAD_BACKGROUND }}
			>
				<SignatureCanvas
					key={padInstanceKey}
					ref={padRef}
					penColor={PEN_COLOR}
					backgroundColor={PAD_BACKGROUND}
					minWidth={0.5}
					maxWidth={2.5}
					velocityFilterWeight={0.7}
					canvasProps={{
						className: "block w-full touch-none bg-black",
						style: {
							width: "100%",
							height: padHeight,
							backgroundColor: PAD_BACKGROUND,
							display: "block",
						},
						"aria-label": "Signature pad",
					}}
				/>
			</div>
			<div className="flex justify-end">
				<Button
					type="button"
					variant="ghost"
					size="sm"
					disabled={disabled}
					onClick={clearPad}
				>
					Clear signature
				</Button>
			</div>
		</div>
	)
})
