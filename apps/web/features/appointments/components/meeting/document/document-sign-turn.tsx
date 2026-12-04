"use client"

import * as React from "react"

/**
 * "Your turn to sign" signal shared between each document card and the compact live session
 * chrome (Sign tab, "Sign now" strip). Each `DocumentActions` card registers while its own
 * Sign Document button is shown and enabled, with the same click handler, so the tab can never
 * disagree with the card. Without a provider (desktop, tests) registering is a no-op.
 */
export type DocumentSignTurn = {
	documentId: string
	documentName?: string
	/** Same action as the card's Sign Document button. */
	startSigning: () => void
}

type Registry = {
	register: (turn: DocumentSignTurn) => void
	unregister: (documentId: string) => void
}

const DocumentSignTurnContext = React.createContext<Registry | null>(null)

/** Owner side: returns the provider value and the documents that are the viewer's turn now. */
export function useDocumentSignTurnRegistry() {
	const [turns, setTurns] = React.useState<DocumentSignTurn[]>([])
	const registry = React.useMemo<Registry>(
		() => ({
			register: turn =>
				setTurns(current => [...current.filter(t => t.documentId !== turn.documentId), turn]),
			unregister: documentId =>
				setTurns(current =>
					current.some(t => t.documentId === documentId)
						? current.filter(t => t.documentId !== documentId)
						: current
				),
		}),
		[]
	)
	return { registry, turns }
}

export function DocumentSignTurnProvider({
	registry,
	children,
}: {
	/** `null` turns registration off (desktop layout). */
	registry: Registry | null
	children: React.ReactNode
}) {
	return (
		<DocumentSignTurnContext.Provider value={registry}>{children}</DocumentSignTurnContext.Provider>
	)
}

/** Card side: registered while `active` (the Sign Document button is shown and enabled). */
export function useRegisterDocumentSignTurn(
	active: boolean,
	documentId: string,
	documentName: string | undefined,
	startSigning: () => void
) {
	const registry = React.useContext(DocumentSignTurnContext)
	const startRef = React.useRef(startSigning)
	React.useLayoutEffect(() => {
		startRef.current = startSigning
	})
	React.useEffect(() => {
		if (!registry || !active) return undefined
		registry.register({ documentId, documentName, startSigning: () => startRef.current() })
		return () => registry.unregister(documentId)
	}, [registry, active, documentId, documentName])
}
