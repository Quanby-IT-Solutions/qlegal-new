import { useEffect, useMemo, useState } from "react"

import {
	signatureAutoRotation,
	signatureInkBox,
	type InkBox,
} from "@repo/qsign-contracts/signature-orientation"

import type { FieldRotation } from "./field-rotation.js"

export { effectiveSignatureRotation } from "@repo/qsign-contracts/signature-orientation"

/** The parts of an overlay field the auto-rotation rule reads. */
export type AutoRotationOverlay = {
	id: string
	type: string
	rotation?: FieldRotation
	size: { width: number; height: number }
}

/**
 * Extra clockwise rotation (0 or 270) for each overlay whose signature image is vertical,
 * so a vertical signature lies horizontally inside a horizontal plotted signature field.
 *
 * `imageSrcFor` returns the image the overlay draws (undefined when it draws none). The ink
 * box is measured asynchronously from the image itself, the same way the sealed-PDF merge
 * measures it, so preview and sealed PDF agree without storing anything.
 */
export function useSignatureAutoRotations(
	fields: readonly AutoRotationOverlay[],
	imageSrcFor: (field: AutoRotationOverlay) => string | undefined
): ReadonlyMap<string, 0 | 270> {
	const candidates = fields
		.filter(field => field.type === "SIGNATURE")
		.map(field => ({ field, src: imageSrcFor(field) }))
		.filter((c): c is { field: AutoRotationOverlay; src: string } =>
			Boolean(c.src?.startsWith("data:image/"))
		)
	const entries = candidates.map(c => ({
		id: c.field.id,
		type: c.field.type,
		rotation: c.field.rotation ?? 0,
		width: c.field.size.width,
		height: c.field.size.height,
		src: c.src,
	}))
	const key = JSON.stringify(entries)

	const [inkBySrc, setInkBySrc] = useState<ReadonlyMap<string, InkBox | null>>(new Map())

	useEffect(() => {
		let cancelled = false
		const parsed = JSON.parse(key) as { src: string }[]
		const missing = Array.from(new Set(parsed.map(e => e.src)))
		if (missing.length === 0) return
		void Promise.all(missing.map(async src => [src, await signatureInkBox(src)] as const)).then(
			measured => {
				if (cancelled) return
				setInkBySrc(prev => {
					const next = new Map(prev)
					for (const [src, ink] of measured) next.set(src, ink)
					return next
				})
			}
		)
		return () => {
			cancelled = true
		}
	}, [key])

	return useMemo(() => {
		const result = new Map<string, 0 | 270>()
		const parsed = JSON.parse(key) as {
			id: string
			type: string
			rotation: number
			width: number
			height: number
			src: string
		}[]
		for (const entry of parsed) {
			const ink = inkBySrc.get(entry.src)
			if (!ink) continue
			const auto = signatureAutoRotation(entry, ink)
			if (auto) result.set(entry.id, auto)
		}
		return result
	}, [key, inkBySrc])
}
