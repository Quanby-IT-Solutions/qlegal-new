"use client"

import { useLayoutEffect, useRef, useState, type ReactNode } from "react"

import { cn } from "@/core/lib/utils"

/**
 * Scales a fixed letter/A4 document page to fit its container width and centers it.
 * Avoids the old origin-top-left + fixed scale layout that clips on tablet.
 */
export function ScaledDocumentPreviewFrame({
	children,
	className,
}: {
	children: ReactNode
	className?: string
}) {
	const viewportRef = useRef<HTMLDivElement>(null)
	const contentRef = useRef<HTMLDivElement>(null)
	const [scale, setScale] = useState(1)
	const [pageSize, setPageSize] = useState({ width: 0, height: 0 })

	useLayoutEffect(() => {
		const viewport = viewportRef.current
		const content = contentRef.current
		if (!viewport || !content) return

		const update = () => {
			const width = Math.max(content.scrollWidth, content.offsetWidth, 1)
			const height = Math.max(content.scrollHeight, content.offsetHeight, 1)
			const styles = getComputedStyle(viewport)
			const padX =
				(Number.parseFloat(styles.paddingLeft) || 0) +
				(Number.parseFloat(styles.paddingRight) || 0)
			const available = Math.max(viewport.clientWidth - padX, 1)
			setScale(Math.min(1, available / width))
			setPageSize({ width, height })
		}

		update()
		const resizeObserver = new ResizeObserver(update)
		resizeObserver.observe(viewport)
		resizeObserver.observe(content)

		const mutationObserver = new MutationObserver(update)
		mutationObserver.observe(content, {
			subtree: true,
			childList: true,
			characterData: true,
		})

		return () => {
			resizeObserver.disconnect()
			mutationObserver.disconnect()
		}
	}, [])

	const scaledWidth = pageSize.width ? pageSize.width * scale : undefined
	const scaledHeight = pageSize.height ? pageSize.height * scale : undefined

	return (
		<div
			ref={viewportRef}
			className={cn("overflow-auto rounded-lg border bg-gray-100 p-4", className)}
		>
			<div className="mx-auto" style={{ width: scaledWidth, height: scaledHeight }}>
				<div
					ref={contentRef}
					className="origin-top-left"
					style={{
						transform: `scale(${scale})`,
						transformOrigin: "top left",
					}}
				>
					{children}
				</div>
			</div>
		</div>
	)
}
