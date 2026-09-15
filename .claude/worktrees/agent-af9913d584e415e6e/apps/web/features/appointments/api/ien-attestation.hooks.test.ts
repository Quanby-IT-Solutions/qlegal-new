import { describe, expect, it, vi } from "vitest"

import { useIenAttestationTemplateReadinessQuery } from "./ien-attestation.hooks"

const mocks = vi.hoisted(() => ({
	useQuery: vi.fn((options: unknown) => options),
}))

vi.mock("@tanstack/react-query", () => ({
	useMutation: vi.fn(),
	useQuery: mocks.useQuery,
	useQueryClient: vi.fn(() => ({
		invalidateQueries: vi.fn(),
	})),
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		ienAttestation: {
			listTemplates: {
				queryOptions: vi.fn((options?: unknown) => ({
					queryKey: ["ienAttestation", "listTemplates"],
					...((options as Record<string, unknown> | undefined) ?? {}),
				})),
				key: vi.fn(() => ["ienAttestation", "listTemplates"]),
			},
			templateReadiness: {
				queryOptions: vi.fn((options?: unknown) => ({
					queryKey: ["ienAttestation", "templateReadiness"],
					...((options as Record<string, unknown> | undefined) ?? {}),
				})),
				key: vi.fn(() => ["ienAttestation", "templateReadiness"]),
			},
			key: vi.fn(() => ["ienAttestation"]),
		},
	},
	orpcClient: {
		ienAttestation: {},
	},
}))

describe("useIenAttestationTemplateReadinessQuery", () => {
	it("stays disabled until an appointment or selected acts are provided", () => {
		useIenAttestationTemplateReadinessQuery({})

		expect(mocks.useQuery).toHaveBeenCalledWith(
			expect.objectContaining({
				enabled: false,
				queryKey: ["ienAttestation", "templateReadiness", {}],
			})
		)
	})

	it("requests readiness for selected notarial acts", () => {
		useIenAttestationTemplateReadinessQuery({
			appointmentId: "apt_123",
			selected: [
				{
					notarizationType: "jurat",
					sessionMode: "remote",
					signingMode: "live",
					role: "enp",
				},
			],
		})

		expect(mocks.useQuery).toHaveBeenCalledWith(
			expect.objectContaining({
				enabled: true,
				queryKey: [
					"ienAttestation",
					"templateReadiness",
					{
						appointmentId: "apt_123",
						selected: [
							{
								notarizationType: "jurat",
								sessionMode: "remote",
								signingMode: "live",
								role: "enp",
							},
						],
					},
				],
			})
		)
	})

	it("can request readiness from selected acts without appointment inference", () => {
		useIenAttestationTemplateReadinessQuery({
			selected: [
				{
					notarizationType: "acknowledgment",
					sessionMode: "remote",
					signingMode: "live",
					role: "enp",
				},
			],
		})

		expect(mocks.useQuery).toHaveBeenCalledWith(
			expect.objectContaining({
				enabled: true,
				queryKey: [
					"ienAttestation",
					"templateReadiness",
					{
						selected: [
							{
								notarizationType: "acknowledgment",
								sessionMode: "remote",
								signingMode: "live",
								role: "enp",
							},
						],
					},
				],
			})
		)
	})
})
