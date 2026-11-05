# Generated API Contracts

`contracts/openapi.json` is generated from the implemented FastAPI/Pydantic schemas. `contracts/generated/api.d.ts` is generated from that OpenAPI document for frontend consumption through `apps/web/src/api/`.

Run `python tools/projectctl.py generate-contract` after an authorized schema change and `python tools/projectctl.py verify-contract` to detect drift. Do not hand-author product response interfaces or fabricated placeholder schemas. The current endpoint inventory and ownership rules are in [API_CONTRACT.md](../docs/API_CONTRACT.md); the frozen Phase 1 origin of this boundary does not limit the current API to the original endpoints.
