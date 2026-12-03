import * as React from "react"

export type ElementSize = { width: number; height: number }

/** Tracks an element's content box with ResizeObserver (container-based sizing). */
export function useElementSize<T extends HTMLElement>(): [React.RefCallback<T>, ElementSize] {
	const [size, setSize] = React.useState<ElementSize>({ width: 0, height: 0 })
	const observerRef = React.useRef<ResizeObserver | null>(null)

	const ref = React.useCallback((node: T | null) => {
		observerRef.current?.disconnect()
		observerRef.current = null
		if (!node || typeof ResizeObserver === "undefined") return
		const update = (width: number, height: number) => {
			const w = Math.round(width)
			const h = Math.round(height)
			setSize(prev => (prev.width === w && prev.height === h ? prev : { width: w, height: h }))
		}
		const rect = node.getBoundingClientRect()
		update(rect.width, rect.height)
		const observer = new ResizeObserver(entries => {
			const entry = entries[0]
			if (entry) update(entry.contentRect.width, entry.contentRect.height)
		})
		observer.observe(node)
		observerRef.current = observer
	}, [])

	React.useEffect(() => () => observerRef.current?.disconnect(), [])

	return [ref, size]
}
