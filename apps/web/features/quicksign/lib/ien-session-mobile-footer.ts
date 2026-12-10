/**
 * Mobile (< md) /ien-session sticky footer: the active document step's real primary action(s),
 * resolved from the same flags the desktop step panel uses. Pure so it can be tested.
 */

export type IenMobileFooterActionKey =
	| "add-signers"
	| "continue-to-plot"
	| "place-field"
	| "continue-to-parties"
	| "confirm-location"
	| "send-links"
	| "continue-to-enp"
	| "sign-document"
	| "finish-session"

export type IenMobileFooterAction = {
	key: IenMobileFooterActionKey
	label: string
	variant: "default" | "outline"
	disabled: boolean
	loading?: boolean
}

export type IenMobileFooter = {
	actions: IenMobileFooterAction[]
	/** A status shown in place of a button (e.g. "Signing links sent"). */
	status: string | null
	hint: string | null
}

export function resolveIenMobileFooter(args: {
	stage: "witnesses" | "plot" | "parties" | "enp"
	/** State of the next step ("locked" disables Continue). */
	nextStepLocked: boolean
	isPreSigned: boolean
	// Witnesses: pre-signed review documents need signers saved (`signersConfirmedAt`) first.
	needsSigners?: boolean
	addSignersDisabled?: boolean
	// Plot fields
	plotDone: boolean
	placementActive: boolean
	placeLabel: string
	placeDisabled: boolean
	placeLoading: boolean
	// Parties sign
	linksSent: boolean
	locationRequired: boolean
	sendLabel: string
	sendDisabled: boolean
	sendLoading: boolean
	partiesComplete: boolean
	// ENP seal
	enpSigned: boolean
	enpReady: boolean
	signLabel: string
	signDisabled: boolean
}): IenMobileFooter | null {
	const none = { status: null, hint: null }
	switch (args.stage) {
		case "witnesses":
			if (args.needsSigners) {
				return {
					...none,
					actions: [
						{
							key: "add-signers",
							label: "Add signers",
							variant: "default",
							disabled: Boolean(args.addSignersDisabled),
						},
					],
				}
			}
			return {
				...none,
				actions: [
					{
						key: "continue-to-plot",
						label: "Continue to plot fields",
						variant: "default",
						disabled: args.nextStepLocked,
					},
				],
			}
		case "plot": {
			const actions: IenMobileFooterAction[] = []
			// The plotter owns its own finish while it is open; fields plotted cannot be re-placed.
			if (!args.plotDone && !args.placementActive) {
				actions.push({
					key: "place-field",
					label: args.placeLabel,
					variant: "outline",
					disabled: args.placeDisabled,
					loading: args.placeLoading,
				})
			}
			actions.push({
				key: "continue-to-parties",
				label: "Continue to parties sign",
				variant: "default",
				disabled: !args.plotDone || args.nextStepLocked,
			})
			return {
				status: null,
				actions,
				hint: args.plotDone ? null : "Place a signature field first.",
			}
		}
		case "parties":
			if (!args.linksSent) {
				if (args.locationRequired) {
					return {
						status: null,
						actions: [
							{
								key: "confirm-location",
								label: "Confirm location and attestation",
								variant: "default",
								disabled: false,
							},
						],
						hint: "Confirm signing location and ENP attestation above before sending links.",
					}
				}
				return {
					...none,
					actions: [
						{
							key: "send-links",
							label: args.sendLabel,
							variant: "default",
							disabled: args.sendDisabled,
							loading: args.sendLoading,
						},
					],
				}
			}
			if (args.partiesComplete) {
				return {
					status: null,
					actions: [
						{
							key: "continue-to-enp",
							label: "Continue to ENP seal",
							variant: "default",
							disabled: args.nextStepLocked,
						},
					],
					hint: args.nextStepLocked
						? args.isPreSigned
							? "The ENP seal unlocks after required parties attest and any live signatures are complete."
							: "The ENP seal unlocks after the parties finish signing."
						: null,
				}
			}
			return {
				actions: [],
				status: "Signing links sent",
				hint: args.isPreSigned
					? "The ENP seal unlocks after required parties attest and any live signatures are complete."
					: "The ENP seal unlocks after the parties finish signing.",
			}
		case "enp":
			if (args.enpSigned) return null
			if (!args.enpReady) {
				return {
					status: null,
					actions: [
						{
							key: "sign-document",
							label: "Sign document",
							variant: "default",
							disabled: true,
						},
					],
					hint: "Complete party signing before sealing this document.",
				}
			}
			return {
				status: null,
				actions: [
					{
						key: "sign-document",
						label: args.signLabel,
						variant: "default",
						disabled: args.signDisabled,
					},
				],
				hint: null,
			}
	}
}

/**
 * Session-level mobile footer once every document is done: one "Finish session" that publishes
 * the entries to the notarial book. Only shown when publishing can succeed (sealed, plus ENB for
 * pre-signed sessions), and gone once the book is updated.
 */
export function resolveIenFinishSessionFooter(args: {
	notarizationComplete: boolean
	notarialBookPublished: boolean
	publishing: boolean
	disabled: boolean
}): IenMobileFooter | null {
	if (!args.notarizationComplete || args.notarialBookPublished) return null
	return {
		status: null,
		actions: [
			{
				key: "finish-session",
				label: "Finish session",
				variant: "default",
				disabled: args.disabled,
				loading: args.publishing,
			},
		],
		hint: "Adds the entries to your notarial book",
	}
}
