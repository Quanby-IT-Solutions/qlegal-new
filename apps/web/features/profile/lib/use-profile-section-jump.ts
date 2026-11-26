"use client"

import * as React from "react"

import { activateProfileJump } from "./profile-section-jump"
import { parseProfileHash, type EnpJumpHash, type EnpJumpSection } from "./profile-tabs"

export function useProfileSectionJump(
	sections: readonly EnpJumpSection[],
	options?: { enabled?: boolean }
) {
	const enabled = options?.enabled ?? true
	const [activeHash, setActiveHash] = React.useState<EnpJumpHash | null>(null)
	const allowed = React.useMemo(() => new Set(sections.map(section => section.hash)), [sections])

	const jumpTo = React.useCallback(
		(hash: EnpJumpHash) => {
			if (!allowed.has(hash)) return
			setActiveHash(hash)
			activateProfileJump(hash, { updateHash: true, scroll: true })
		},
		[allowed]
	)

	React.useEffect(() => {
		if (!enabled) return

		const applyHash = (updateHash = false) => {
			const hash = parseProfileHash(window.location.hash)
			if (!hash || !allowed.has(hash)) return
			setActiveHash(hash)
			requestAnimationFrame(() => {
				requestAnimationFrame(() => {
					activateProfileJump(hash, { updateHash, scroll: true })
				})
			})
		}

		applyHash(false)
		const onHashChange = () => applyHash(false)
		window.addEventListener("hashchange", onHashChange)
		return () => window.removeEventListener("hashchange", onHashChange)
	}, [allowed, enabled])

	return { activeHash, jumpTo }
}
