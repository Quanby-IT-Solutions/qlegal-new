export type SigningUiUser = {
	id: string
	name?: string | null
	email?: string | null
}

/**
 * How the host proves who is calling.
 *
 * Cookie sessions can return an empty header set and rely on `credentials`.
 * Token sessions return `Authorization` (or whatever the host's API expects).
 */
export type SigningUiAuth = {
	getHeaders: () => HeadersInit | Promise<HeadersInit>
	getUser: () => SigningUiUser | null | Promise<SigningUiUser | null>
}

/** A field the overlay can draw. Hosts map their own rows into this shape. */
export type SigningUiField = {
	id: string
	type: string
	label: string
	pageNumber: number
	x: number
	y: number
	width: number
	height: number
	signed: boolean
	signatureValue?: string
	previewValue?: string
	rotation?: 0 | 90 | 180 | 270
	interactive?: boolean
	color?: string
	recipientId?: string
	required?: boolean
	placeholder?: string
	options?: string[]
	/** Server-owned rows are not sent back on a whole-set save. */
	purpose?: string | null
}

/** A saved placement, in the shared geometry helper's shape. */
export type SigningUiSavedLayout = {
	id: string
	name: string
	layout: {
		roles: { index: number; label: string }[]
		fields: Array<{
			type: string
			label: string
			placeholder?: string
			required: boolean
			options: string[]
			roleIndex: number
			pageNumber: number
			x: number
			y: number
			width: number
			height: number
			rotation?: 0 | 90 | 180 | 270
		}>
		sourcePage: { width: number; height: number }
	}
}

/** Extra facts a completion may need. Hosts that only seal by id omit this. */
export type SigningUiSubmitInput = {
	envelopeId?: string
	p12Base64?: string
	passphrase?: string
	mfaCode?: string
	/** Version id returned by the host assent slot. Omitted when the host has none. */
	assentVersionId?: string
}

/**
 * The host's documents and fields. Every method is an async function on a
 * plain object, so a caller can use it outside React render.
 */
export type SigningUiDataSource = {
	loadDocument: (documentId: string) => Promise<{ url: string }>
	listFields: (documentId: string) => Promise<SigningUiField[]>
	saveField: (documentId: string, field: SigningUiField) => Promise<void>
	/**
	 * Whole-set replace used by the placement editor. Absent on hosts that
	 * only sign. The editor refuses to plot when this is missing.
	 */
	saveFields?: (documentId: string, fields: SigningUiField[]) => Promise<void>
	listLayouts?: () => Promise<SigningUiSavedLayout[]>
	saveLayout?: (input: {
		documentId: string
		name: string
		roleLabels: string[]
		pageSize: { width: number; height: number }
	}) => Promise<void>
	deleteLayout?: (layoutId: string) => Promise<void>
	decline?: (input: { documentId: string; envelopeId?: string; reason: string }) => Promise<void>
	signField: (
		documentId: string,
		fieldId: string,
		signature: {
			dataUrl: string
			type: "drawn" | "typed" | "uploaded" | "default"
			/** The signer's IANA timezone, when the host collected one. */
			clientTimezone?: string
		}
	) => Promise<void>
	submit: (documentId: string, input?: SigningUiSubmitInput) => Promise<unknown>
}
