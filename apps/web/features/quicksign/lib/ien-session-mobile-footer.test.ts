import { describe, expect, it } from "vitest"

import { resolveIenFinishSessionFooter, resolveIenMobileFooter } from "./ien-session-mobile-footer"

const base = {
	stage: "witnesses" as const,
	nextStepLocked: false,
	isPreSigned: false,
	plotDone: false,
	placementActive: false,
	placeLabel: "Place signature field",
	placeDisabled: false,
	placeLoading: false,
	linksSent: false,
	locationRequired: false,
	sendLabel: "Send sign links",
	sendDisabled: false,
	sendLoading: false,
	partiesComplete: false,
	enpSigned: false,
	enpReady: false,
	signLabel: "Sign document",
	signDisabled: false,
}

describe("resolveIenMobileFooter", () => {
	it("Witnesses: Continue to plot fields, locked while plot is locked", () => {
		expect(resolveIenMobileFooter(base)?.actions).toEqual([
			{
				key: "continue-to-plot",
				label: "Continue to plot fields",
				variant: "default",
				disabled: false,
			},
		])
		expect(resolveIenMobileFooter({ ...base, nextStepLocked: true })?.actions[0]?.disabled).toBe(
			true
		)
	})

	it("Witnesses: Add signers until signers are saved, then Continue to plot fields", () => {
		const before = resolveIenMobileFooter({
			...base,
			isPreSigned: true,
			nextStepLocked: true,
			needsSigners: true,
		})
		expect(before?.actions).toEqual([
			{ key: "add-signers", label: "Add signers", variant: "default", disabled: false },
		])
		expect(before?.hint).toBeNull()
		expect(
			resolveIenMobileFooter({
				...base,
				isPreSigned: true,
				needsSigners: true,
				addSignersDisabled: true,
			})?.actions[0]?.disabled
		).toBe(true)
		expect(
			resolveIenMobileFooter({ ...base, isPreSigned: true, needsSigners: false })?.actions
		).toEqual([
			{
				key: "continue-to-plot",
				label: "Continue to plot fields",
				variant: "default",
				disabled: false,
			},
		])
	})

	it("Plot: stacked Place + Continue, Continue disabled with the hint until fields are plotted", () => {
		const locked = resolveIenMobileFooter({ ...base, stage: "plot" })!
		expect(locked.actions.map(a => [a.key, a.variant, a.disabled])).toEqual([
			["place-field", "outline", false],
			["continue-to-parties", "default", true],
		])
		expect(locked.hint).toBe("Place a signature field first.")

		const ready = resolveIenMobileFooter({ ...base, stage: "plot", plotDone: true })!
		expect(ready.actions.map(a => [a.key, a.disabled])).toEqual([["continue-to-parties", false]])
		expect(ready.hint).toBeNull()
	})

	it("Plot: Place follows the existing plot gate", () => {
		const footer = resolveIenMobileFooter({ ...base, stage: "plot", placeDisabled: true })!
		expect(footer.actions[0]).toMatchObject({ key: "place-field", disabled: true })
	})

	it("Parties sign: confirm location first, then Send sign links", () => {
		const location = resolveIenMobileFooter({
			...base,
			stage: "parties",
			plotDone: true,
			locationRequired: true,
		})!
		expect(location.actions.map(a => a.key)).toEqual(["confirm-location"])
		expect(location.actions[0]?.label).toBe("Confirm location and attestation")
		expect(location.hint).toBe(
			"Confirm signing location and ENP attestation above before sending links."
		)

		const send = resolveIenMobileFooter({ ...base, stage: "parties", plotDone: true })!
		expect(send.actions).toEqual([
			{
				key: "send-links",
				label: "Send sign links",
				variant: "default",
				disabled: false,
				loading: false,
			},
		])
	})

	it("Parties sign after links: status while waiting, Continue to ENP seal once complete", () => {
		const waiting = resolveIenMobileFooter({
			...base,
			stage: "parties",
			linksSent: true,
			nextStepLocked: true,
		})!
		expect(waiting.actions).toEqual([])
		expect(waiting.status).toBe("Signing links sent")
		expect(waiting.hint).toBe("The ENP seal unlocks after the parties finish signing.")

		const done = resolveIenMobileFooter({
			...base,
			stage: "parties",
			linksSent: true,
			partiesComplete: true,
		})!
		expect(done.actions.map(a => [a.key, a.disabled])).toEqual([["continue-to-enp", false]])
	})

	it("ENP seal: Sign document with no hint (approved mobile design); nothing once sealed", () => {
		const ready = resolveIenMobileFooter({ ...base, stage: "enp", enpReady: true })!
		expect(ready.actions.map(a => [a.key, a.label, a.disabled])).toEqual([
			["sign-document", "Sign document", false],
		])
		expect(ready.hint).toBeNull()

		const waiting = resolveIenMobileFooter({ ...base, stage: "enp" })!
		expect(waiting.actions[0]?.disabled).toBe(true)
		expect(waiting.hint).toBe("Complete party signing before sealing this document.")

		expect(resolveIenMobileFooter({ ...base, stage: "enp", enpSigned: true })).toBeNull()
	})
})

describe("resolveIenFinishSessionFooter", () => {
	const finish = {
		notarizationComplete: true,
		notarialBookPublished: false,
		publishing: false,
		disabled: false,
	}

	it("shows one Finish session with the notarial book hint once the session is done", () => {
		expect(resolveIenFinishSessionFooter(finish)).toEqual({
			status: null,
			actions: [
				{
					key: "finish-session",
					label: "Finish session",
					variant: "default",
					disabled: false,
					loading: false,
				},
			],
			hint: "Adds the entries to your notarial book",
		})
	})

	it("is absent until publishing can succeed, and after the book is updated", () => {
		expect(resolveIenFinishSessionFooter({ ...finish, notarizationComplete: false })).toBeNull()
		expect(resolveIenFinishSessionFooter({ ...finish, notarialBookPublished: true })).toBeNull()
	})

	it("shows loading while publishing", () => {
		expect(
			resolveIenFinishSessionFooter({ ...finish, publishing: true })?.actions[0]
		).toMatchObject({ loading: true })
	})
})
