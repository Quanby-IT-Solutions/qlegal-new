"use client"

import * as React from "react"
import dynamic from "next/dynamic"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import "@syncfusion/ej2-base/styles/material.css"
import "@syncfusion/ej2-inputs/styles/material.css"

const SignatureComponent = dynamic(
	() => import("@syncfusion/ej2-react-inputs").then(m => m.SignatureComponent),
	{ ssr: false }
)

export type EnbSignaturePadHandle = {
	getSignatureDataUrl: () => string | null
	clear: () => void
}

export const EnbSignaturePad = React.forwardRef<
	EnbSignaturePadHandle,
	{ disabled?: boolean; className?: string; padHeight?: number }
>(function EnbSignaturePad({ disabled, className, padHeight = 140 }, ref) {
	const signatureRef = React.useRef<any>(null)
	const [ready, setReady] = React.useState(false)

	React.useEffect(() => {
		setReady(true)
	}, [])

	React.useImperativeHandle(ref, () => ({
		getSignatureDataUrl: () => {
			const instance = signatureRef.current
			if (!instance) return null
			if (typeof instance.isEmpty === "function" && instance.isEmpty()) return null
			const data = instance.getSignature?.("Png")
			return typeof data === "string" && data.length > 32 ? data : null
		},
		clear: () => {
			signatureRef.current?.clear?.()
		},
	}))

	return (
		<div className={cn("space-y-2", className)}>
			<p className="text-muted-foreground text-xs">Draw your signature below</p>
			<div
				className={cn(
					"border-border bg-background overflow-hidden rounded-md border",
					disabled && "pointer-events-none opacity-60"
				)}
			>
				{ready ? (
					<SignatureComponent
						ref={signatureRef}
						id="enb-signature-pad"
						height={`${padHeight}px`}
						width="100%"
						strokeColor="#111827"
						backgroundColor="#ffffff"
						minStrokeWidth={0.5}
						maxStrokeWidth={2.5}
						velocity={0.7}
					/>
				) : (
					<div
						className="text-muted-foreground flex items-center justify-center text-xs"
						style={{ height: padHeight }}
					>
						Loading signature pad…
					</div>
				)}
			</div>
			<div className="flex justify-end">
				<Button
					type="button"
					variant="ghost"
					size="sm"
					className="text-xs"
					disabled={disabled}
					onClick={() => signatureRef.current?.clear?.()}
				>
					Clear signature
				</Button>
			</div>
		</div>
	)
})
