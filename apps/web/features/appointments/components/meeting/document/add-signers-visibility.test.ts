import {
	placedFieldsText,
	shouldShowAddSigners,
	shouldShowEditSignatureFields,
	shouldShowChangeSigningOrder,
	shouldShowPlotSignatureFields,
} from "./add-signers-visibility"

const ready = {
	canManageSigning: true,
	hasDoconchainProject: true,
	plotCompleted: false,
	presignedEnpDoconchain: false,
	signerUserIdsLength: 0,
}

const plotReady = {
	declined: false,
	canManageSigning: true,
	hasDoconchainProject: true,
	presignedEnpDoconchain: false,
	signerUserIdsLength: 2,
	plotCompleted: false,
	allSignersDone: false,
	hasPlotHandler: true,
	mixedNeedsLiveSigners: false,
	pendingLiveSignersLength: 0,
	signersConfirmed: false,
}

describe("shouldShowAddSigners", () => {
	it("is available for a live document before anyone is assigned", () => {
		expect(shouldShowAddSigners(ready)).toBe(true)
	})

	it("hides on a live document once signers are assigned (unchanged)", () => {
		expect(shouldShowAddSigners({ ...ready, signerUserIdsLength: 2 })).toBe(false)
		expect(shouldShowAddSigners({ ...ready, signerUserIdsLength: 2, signersConfirmed: true })).toBe(
			false
		)
	})

	it("is available for a pure pre-signed document even when no one is assigned yet", () => {
		expect(
			shouldShowAddSigners({
				...ready,
				presignedEnpDoconchain: true,
				signerUserIdsLength: 0,
			})
		).toBe(true)
	})

	it("is available for a mixed pre-signed document until the ENP confirms the list", () => {
		expect(
			shouldShowAddSigners({
				...ready,
				presignedEnpDoconchain: true,
				signerUserIdsLength: 3,
			})
		).toBe(true)
		expect(
			shouldShowAddSigners({
				...ready,
				presignedEnpDoconchain: true,
				signerUserIdsLength: 3,
				signersConfirmed: false,
			})
		).toBe(true)
	})

	it("hides Add Signers on a pre-signed document after the ENP confirms the list", () => {
		expect(
			shouldShowAddSigners({
				...ready,
				presignedEnpDoconchain: true,
				signerUserIdsLength: 3,
				signersConfirmed: true,
			})
		).toBe(false)
	})

	it("hides after plot is confirmed, and when the viewer cannot manage signing", () => {
		expect(
			shouldShowAddSigners({ ...ready, presignedEnpDoconchain: true, plotCompleted: true })
		).toBe(false)
		expect(
			shouldShowAddSigners({ ...ready, presignedEnpDoconchain: true, canManageSigning: false })
		).toBe(false)
		expect(
			shouldShowAddSigners({ ...ready, presignedEnpDoconchain: true, hasDoconchainProject: false })
		).toBe(false)
	})
})

describe("shouldShowChangeSigningOrder", () => {
	const reorderReady = {
		canManageSigning: true,
		hasDoconchainProject: true,
		signerUserIdsLength: 5,
		pendingNonNotaryCount: 3,
		allSignersDone: false,
	}

	it("shows when two or more pending non-notary signers remain", () => {
		expect(shouldShowChangeSigningOrder(reorderReady)).toBe(true)
		expect(
			shouldShowChangeSigningOrder({ ...reorderReady, signerAdmissionMode: "shared_room" })
		).toBe(true)
	})

	it("hides when fewer than two pending remain, queued, done, or unmanaged", () => {
		expect(shouldShowChangeSigningOrder({ ...reorderReady, pendingNonNotaryCount: 1 })).toBe(false)
		expect(
			shouldShowChangeSigningOrder({ ...reorderReady, signerAdmissionMode: "queued_1to1" })
		).toBe(false)
		expect(shouldShowChangeSigningOrder({ ...reorderReady, allSignersDone: true })).toBe(false)
		expect(shouldShowChangeSigningOrder({ ...reorderReady, canManageSigning: false })).toBe(false)
		expect(shouldShowChangeSigningOrder({ ...reorderReady, declined: true })).toBe(false)
	})
})

describe("shouldShowPlotSignatureFields", () => {
	it("shows Plot on a live document once signers are assigned, even without signersConfirmed", () => {
		expect(shouldShowPlotSignatureFields(plotReady)).toBe(true)
	})

	it("hides Plot on a live document before anyone is assigned (unchanged)", () => {
		expect(shouldShowPlotSignatureFields({ ...plotReady, signerUserIdsLength: 0 })).toBe(false)
	})

	it("hides Plot on a pre-signed document until the ENP confirms the signer list", () => {
		expect(
			shouldShowPlotSignatureFields({
				...plotReady,
				presignedEnpDoconchain: true,
				signerUserIdsLength: 3,
				signersConfirmed: false,
			})
		).toBe(false)
	})

	it("shows Plot on a pre-signed document after confirm, and hides it after plot", () => {
		expect(
			shouldShowPlotSignatureFields({
				...plotReady,
				presignedEnpDoconchain: true,
				signerUserIdsLength: 3,
				signersConfirmed: true,
			})
		).toBe(true)
		expect(
			shouldShowPlotSignatureFields({
				...plotReady,
				presignedEnpDoconchain: true,
				signerUserIdsLength: 3,
				signersConfirmed: true,
				plotCompleted: true,
			})
		).toBe(false)
	})

	it("hides Plot on a pre-signed document when confirmed but no assignments were saved", () => {
		expect(
			shouldShowPlotSignatureFields({
				...plotReady,
				presignedEnpDoconchain: true,
				signerUserIdsLength: 0,
				signersConfirmed: true,
			})
		).toBe(false)
	})

	it("hides Plot once qsign fields are placed, even before plot completes", () => {
		expect(shouldShowPlotSignatureFields({ ...plotReady, placedFieldCount: 0 })).toBe(true)
		expect(shouldShowPlotSignatureFields({ ...plotReady, placedFieldCount: 2 })).toBe(false)
	})
})

const editReady = {
	declined: false,
	isQsignPlacement: true,
	canManageSigning: true,
	plotCompleted: false,
	allSignersDone: false,
	showPlotFields: false,
	canEditFields: true,
	placedFieldCount: 2,
}

describe("shouldShowEditSignatureFields", () => {
	it("shows Edit when Plot gives way to placed fields", () => {
		expect(shouldShowEditSignatureFields(editReady)).toBe(true)
	})

	it("never shows Edit alongside Plot", () => {
		expect(shouldShowEditSignatureFields({ ...editReady, showPlotFields: true })).toBe(false)
	})

	it("hides Edit before any fields are placed, even when Plot is also hidden", () => {
		expect(shouldShowEditSignatureFields({ ...editReady, placedFieldCount: 0 })).toBe(false)
		expect(shouldShowEditSignatureFields({ ...editReady, placedFieldCount: undefined })).toBe(false)
	})

	it("hides Edit when locked, plot-completed, declined, done or not qsign", () => {
		expect(shouldShowEditSignatureFields({ ...editReady, canEditFields: false })).toBe(false)
		expect(shouldShowEditSignatureFields({ ...editReady, plotCompleted: true })).toBe(false)
		expect(shouldShowEditSignatureFields({ ...editReady, declined: true })).toBe(false)
		expect(shouldShowEditSignatureFields({ ...editReady, allSignersDone: true })).toBe(false)
		expect(shouldShowEditSignatureFields({ ...editReady, isQsignPlacement: false })).toBe(false)
		expect(shouldShowEditSignatureFields({ ...editReady, canManageSigning: false })).toBe(false)
	})
})

describe("placedFieldsText", () => {
	it("pluralises the count", () => {
		expect(placedFieldsText(1)).toBe("1 field placed")
		expect(placedFieldsText(3)).toBe("3 fields placed")
	})
})
