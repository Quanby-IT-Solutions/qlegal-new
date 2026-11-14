import { mixedToSignReconcileFields } from "./mixed-to-sign-reconcile-status"

describe("mixedToSignReconcileFields", () => {
	it("preserves an already-signed to_sign row so a DocOnChain signature is not wiped", () => {
		expect(mixedToSignReconcileFields("signed")).toEqual({})
	})

	it("still seeds missing or pending to_sign rows as pending", () => {
		expect(mixedToSignReconcileFields("pending")).toEqual({
			status: "pending",
			signedAt: null,
		})
		expect(mixedToSignReconcileFields(undefined)).toEqual({
			status: "pending",
			signedAt: null,
		})
	})
})
