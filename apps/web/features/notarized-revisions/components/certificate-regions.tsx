"use client"

import { cn } from "@/core/lib/utils"

export type CertificateRegion = {
	page: number
	x: number
	y: number
	width: number
	height: number
}

export type CertificateRegionField = { key: string; label: string; tier: string }

/**
 * T-015b: the printed certificate fields as real buttons over the page (sidebar UX §5, phase 2).
 * Fields printed in the same box share one button named after all of them; selecting it opens
 * the first editable row (or the locked row) in Certificate details. Outlines use blue-700 /
 * slate-600 because the PDF page is white in every theme (contrast report rows 152–154).
 */
export function CertificateRegions({
	page,
	scale,
	regions,
	fields = [],
	highlightKey,
	hints = false,
	onRegionClick,
}: {
	page: number
	scale: number
	regions: Record<string, CertificateRegion>
	/** Certificate rows in panel order (labels, tiers). */
	fields?: CertificateRegionField[]
	/** The row being hovered, focused or opened. */
	highlightKey?: string | null
	/** Dashed outline on editable fields (Certificate details tab). */
	hints?: boolean
	onRegionClick?: (key: string) => void
}) {
	const order = [
		...fields.map(field => field.key).filter(key => key in regions),
		...Object.keys(regions).filter(key => !fields.some(field => field.key === key)),
	]
	const groups = new Map<string, { region: CertificateRegion; keys: string[] }>()
	for (const key of order) {
		const region = regions[key]
		if (!region || region.page !== page) continue
		const id = `${region.x}:${region.y}:${region.width}:${region.height}`
		const group = groups.get(id)
		if (group) group.keys.push(key)
		else groups.set(id, { region, keys: [key] })
	}
	const field = (key: string) => fields.find(item => item.key === key)
	const labelOf = (key: string) => field(key)?.label ?? key
	return (
		<>
			{[...groups.values()].map(({ region, keys }) => {
				const editable = keys.filter(key => field(key)?.tier !== "locked")
				const primary = editable[0] ?? keys[0]!
				const locked = editable.length === 0
				const selected = !!highlightKey && keys.includes(highlightKey)
				const name = locked
					? `${keys.map(labelOf).join(", ")} (locked). Show why`
					: `Edit ${editable.map(labelOf).join(", ")}`
				return (
					<button
						key={keys.join(" ")}
						type="button"
						aria-label={name}
						data-region-key={primary}
						data-region-keys={keys.join(" ")}
						data-region-locked={locked ? "true" : undefined}
						data-selected={selected ? "true" : undefined}
						className={cn(
							"absolute rounded-sm outline-offset-1 focus-visible:outline-2 focus-visible:outline-blue-700 focus-visible:outline-solid",
							selected
								? locked
									? "outline-2 outline-slate-600 outline-solid"
									: "outline-2 outline-blue-700 outline-solid"
								: hints && !locked
									? "outline-1 outline-slate-600 outline-dashed"
									: undefined
						)}
						style={{
							left: region.x * scale,
							top: region.y * scale,
							width: region.width * scale,
							height: region.height * scale,
						}}
						onClick={() => onRegionClick?.(primary)}
					/>
				)
			})}
		</>
	)
}
