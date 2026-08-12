# EDG-1 Remove the Public Backend Port Binding

**Epic:** `EDG`
**Audit source:** INFRA-01
**Priority:** Blocking

## Problem / Context

Staging and production compose publish the backend on `0.0.0.0:3000` (`docker-compose.production.yml:68-69`; `docker-compose.staging.yml:73-74`), bypassing the Nginx edge. This is the reachability path that makes API-02/API-03/RL-02 internet-exploitable.

## User Story

As the platform operator, I want the backend reachable only through the edge so that every request passes the edge's controls.

## Acceptance Criteria

- _Given_ both compose files, _when_ deployed, _then_ the backend has `expose:` only, with no `ports:` mapping.
- _Given_ the host's public interface, _when_ port 3000 is probed, _then_ nothing answers.
- _Given_ the edge, _when_ proxying, _then_ app traffic works unchanged.

## Implementation Scope

- Update both staging and production compose files.
- Replace the backend public `ports:` mapping with compose-network-only `expose:`.
- Verify the edge resolves the backend by service name on the compose network.
- Capture a deploy smoke check proving the public port is closed.

## Out of Scope

- Edge deny rules; handled by EDG-3.
- Dev compose bindings; tracked under BLG/INFRA-07.

## Technical Notes

Quick win. Make sure the Nginx upstream uses the backend service name and internal port after the external mapping is removed.

## Definition of Done

Standard definition of done, plus port probe evidence from staging.

## Dependencies

None.

>
