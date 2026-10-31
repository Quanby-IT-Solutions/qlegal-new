"use client"

import * as React from "react"

const PhNoticeHiddenContext = React.createContext(false)

export function PhNoticeHiddenProvider({
	hidden,
	children,
}: {
	hidden: boolean
	children: React.ReactNode
}) {
	return <PhNoticeHiddenContext.Provider value={hidden}>{children}</PhNoticeHiddenContext.Provider>
}

/** Server cookie value so the dashboard banner matches the shell on first paint. */
export function usePhNoticeInitiallyHidden(): boolean {
	return React.useContext(PhNoticeHiddenContext)
}
