import {
	assignedToSignUserIds,
	confirmedQuicksignToSignEmails,
	intendedLiveSignerUserIds,
	mixedToSignReconcileFields,
	shouldEnrollMixedToSignParty,
	splitMixedDoconchainParticipants,
	toSignUserIdsFromConfirmedQuicksignSigners,
} from "./mixed-to-sign-reconcile-status"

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

describe("ENP selection is authoritative after Add Signers save", () => {
	const ENP = "christian-enp"
	const LUKE = "luke-client"
	const CHANO = "chano-montesor"
	// Mixed file: chano is unsigned/to_sign, Luke is presigned. ENP checked
	// only themselves and Luke; chano was unchecked.
	const assignedAfterSave = [LUKE, ENP]
	const fileToSignIds = [CHANO]

	it("inserts missing confirmed to-sign parties after the ENP confirms the list", () => {
		expect(shouldEnrollMixedToSignParty({ signersConfirmed: true, alreadyAssigned: false })).toBe(
			"insert"
		)
		expect(
			assignedToSignUserIds({
				signersConfirmed: true,
				toSignUserIds: fileToSignIds,
				assignedUserIds: assignedAfterSave,
			})
		).toEqual(new Set([CHANO]))
	})

	it("keeps unselected upload parties out of the confirmed to-sign set", () => {
		const signers = [
			{
				email: "clienttestaccount@yopmail.com",
				role: "principal",
				signedAt: null,
				sequenceOrder: 1,
			},
			{ email: "luketest01@yopmail.com", role: "principal", signedAt: null, sequenceOrder: 2 },
			{
				email: "chanomontesor@gmail.com",
				role: "principal",
				signedAt: "2026-11-01",
				sequenceOrder: 3,
			},
			{ email: "christianenp@yopmail.com", role: "notary", signedAt: null, sequenceOrder: 4 },
		]
		expect(confirmedQuicksignToSignEmails(signers, "christianenp@yopmail.com")).toEqual([
			"clienttestaccount@yopmail.com",
			"luketest01@yopmail.com",
		])
		expect(
			toSignUserIdsFromConfirmedQuicksignSigners({
				signers,
				emailByUserId: [
					["dgfg", "clienttestaccount@yopmail.com"],
					["luke", "luketest01@yopmail.com"],
					["chano", "chanomontesor@gmail.com"],
					["enp", "christianenp@yopmail.com"],
				],
				enpUserId: "enp",
				enpEmail: "christianenp@yopmail.com",
			})
		).toEqual(new Set(["dgfg", "luke"]))
	})

	it("still auto-enrolls missing to_sign parties before the ENP confirms", () => {
		expect(shouldEnrollMixedToSignParty({ signersConfirmed: false, alreadyAssigned: false })).toBe(
			"insert"
		)
		expect(
			assignedToSignUserIds({
				signersConfirmed: false,
				toSignUserIds: fileToSignIds,
				assignedUserIds: assignedAfterSave,
			})
		).toEqual(new Set([CHANO]))
	})

	it("updates already-assigned people after confirm (does not drop Luke or the ENP)", () => {
		expect(shouldEnrollMixedToSignParty({ signersConfirmed: true, alreadyAssigned: true })).toBe(
			"update"
		)
	})

	it("live documents are unchanged: this enrollment policy is not used for unsigned/live files", () => {
		// Live flows never call reconcileMixedPreSignedMeetingSigners. The helper
		// must not invent a "confirmed" skip for an unassigned live principal.
		expect(shouldEnrollMixedToSignParty({ signersConfirmed: false, alreadyAssigned: false })).toBe(
			"insert"
		)
		expect(
			assignedToSignUserIds({
				signersConfirmed: false,
				toSignUserIds: [CHANO],
				assignedUserIds: [],
			})
		).toEqual(new Set([CHANO]))
	})
})

describe("DocOnChain roles after a live to_sign party has already signed", () => {
	const ENP = "enp-vega"
	const UNCLE = "uncle-dags"
	const CHANO = "chano-montesor"

	it("keeps a completed live signer as a Signer and a pre-signed party as a Viewer", () => {
		const intended = intendedLiveSignerUserIds({
			participantUserIds: [UNCLE, CHANO, ENP],
			emailByUserId: [
				[UNCLE, "uncledags@yopmail.com"],
				[CHANO, "chanomontesor@gmail.com"],
				[ENP, "vegaclarence77@gmail.com"],
			],
			uploadToSignUserIds: [UNCLE],
			uploadToSignEmails: ["uncledags@yopmail.com"],
		})
		expect(intended).toEqual(new Set([UNCLE]))

		const { liveSigners, viewers } = splitMixedDoconchainParticipants({
			participants: [
				{ userId: UNCLE, email: "uncledags@yopmail.com" },
				{ userId: CHANO, email: "chanomontesor@gmail.com" },
				{ userId: ENP, email: "vegaclarence77@gmail.com" },
			],
			enpUserId: ENP,
			intendedLiveUserIds: intended,
		})
		expect(liveSigners.map(row => row.userId)).toEqual([UNCLE])
		expect(viewers.map(row => row.userId)).toEqual([CHANO])
	})

	it("still lists a live signer after signedAt is set (unlike confirmedQuicksignToSignEmails)", () => {
		const signers = [
			{ email: "uncledags@yopmail.com", role: "principal", signedAt: new Date(), sequenceOrder: 1 },
			{
				email: "chanomontesor@gmail.com",
				role: "principal",
				signedAt: new Date("2026-11-01"),
				sequenceOrder: 2,
			},
			{ email: "vegaclarence77@gmail.com", role: "notary", signedAt: null, sequenceOrder: 3 },
		]
		expect(confirmedQuicksignToSignEmails(signers, "vegaclarence77@gmail.com")).toEqual([])
	})
})
