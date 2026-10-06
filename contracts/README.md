# Generated API Contracts

`contracts/openapi.json` is generated from FastAPI/Pydantic once the Phase 1 API schema exists. `contracts/generated/` is generated from that OpenAPI document for frontend consumption.

Do not hand-author product response interfaces here and do not commit a fabricated placeholder OpenAPI schema merely to satisfy file presence. The contract drift gate begins when Phase 1 materializes the first real Pydantic API contract.
