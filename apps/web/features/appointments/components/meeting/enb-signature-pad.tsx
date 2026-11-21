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

const PAD_THEMES = {
	dark: {
		background: "#000000",
		pen: "#f8fafc",
		surfaceClass: "bg-black",
		canvasClass: "block w-full touch-none bg-black",
	},
	/** Light pad for previews and the register-signature dialog. Sign ENB keeps the dark default. */
	light: {
		background: "#ffffff",
		pen: "#111111",
		surfaceClass: "bg-white",
		canvasClass: "block w-full touch-none bg-white",
	},
} as const

export const EnbSignaturePad = React.forwardRef<
	EnbSignaturePadHandle,
	{
		disabled?: boolean
		className?: string
		padHeight?: number
		/** `dark` is the Sign ENB pad. `light` is a white canvas with dark ink. */
		variant?: "dark" | "light"
		/** Bump when a parent dialog opens so the canvas sizes after layout. */
		layoutKey?: string | number | boolean | null
	}
>(function EnbSignaturePad(
	{ disabled, className, padHeight = 140, variant = "dark", layoutKey = null },
	ref
) {
	const theme = PAD_THEMES[variant]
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
			<p className="text-muted-foreground text-sm">Draw your signature in the box below.</p>
			<div
				className={cn(
					"border-border w-full overflow-hidden rounded-md border",
					theme.surfaceClass,
					disabled && "pointer-events-none opacity-60"
				)}
				style={{ height: padHeight, backgroundColor: theme.background }}
			>
				<SignatureCanvas
					key={padInstanceKey}
					ref={padRef}
					penColor={theme.pen}
					backgroundColor={theme.background}
					minWidth={0.5}
					maxWidth={2.5}
					velocityFilterWeight={0.7}
					canvasProps={{
						"className": theme.canvasClass,
						"style": {
							width: "100%",
							height: padHeight,
							backgroundColor: theme.background,
							display: "block",
						},
						"aria-label": "Signature pad",
					}}
				/>
			</div>
			<div className="flex justify-end">
				<Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={clearPad}>
					Clear signature
				</Button>
			</div>
		</div>
	)
})
