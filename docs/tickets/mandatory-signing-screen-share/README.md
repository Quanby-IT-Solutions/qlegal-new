# Mandatory Signing Screen Share Tickets

**Status:** Done

**Goal:** Require the active signer, including clients, witnesses, and ENPs, to start LiveKit screen sharing before opening any in-session signing flow.

**Product Behavior:**

- When it is a client/principal’s signing turn, a dialog appears before signing.
- The dialog explains that screen sharing is mandatory and provides a screen-share button.
- The signing action stays blocked until LiveKit screen sharing is active.
- After the signer completes their turn, the next signer is prompted separately when they try to sign.
- ENPs are also prompted before ENP/notarial signing actions.

**Important Constraint:** Browsers cannot prove which specific screen/window is shared. Implementation should enforce that the local participant has an active LiveKit screen-share track before signing opens.

**Ticket Files:**

- [Execution Plan](./execution-plan.md)
- [BE-01 Database Screen-Share Acknowledgments](./backend/done-BE-01-database-screen-share-acknowledgments.md)
- [BE-02 Contracts and API Endpoints](./backend/done-BE-02-contracts-and-api-endpoints.md)
- [BE-03 Backend Authorization and Persistence](./backend/done-BE-03-backend-authorization-and-persistence.md)
- [FE-01 Web Query and Mutation Hooks](./frontend/done-FE-01-web-screen-share-hooks.md)
- [FE-02 Mandatory Screen-Share Dialog](./frontend/done-FE-02-signing-screen-share-dialog.md)
- [FE-03 LiveKit Signing Gate](./frontend/done-FE-03-livekit-signing-screen-share-gate.md)
- [FE-04 Meeting Signing Integration](./frontend/done-FE-04-meeting-signing-integration.md)
- [QA-01 End-to-End Verification](./qa/done-QA-01-end-to-end-verification.md)
