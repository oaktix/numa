# Numa — Phase 1 Proof of Concept (Baileys)

Validates the provisional WhatsApp Linked Devices library (`baileys` v7.2.4) against the Phase 1 acceptance criteria in [numa-prd.json](../../docs/numa-prd.json):

- Provider abstraction (`WhatsAppProvider`) isolating Baileys
- Encrypted database-backed session persistence (`AES-256-GCM` + `node:sqlite` or Supabase PostgreSQL)
- Two independent concurrent sessions (`sender-1`, `sender-2`)
- QR code & pairing code authentication
- Inbound message events & outbound text messaging
- Session restoration after worker restart
- Failure isolation & memory consumption tracking

## Run Automated Tests
```bash
npm test
npm run typecheck
```

## Run Interactive Live PoC
```bash
npm run poc
```
Optional environment variables for Supabase PostgreSQL persistence:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NUMA_ENCRYPTION_KEY` (at least 16 characters)

If Supabase env vars are not set, the PoC uses local encrypted SQLite (`numa-poc.db`) via Node's built-in `node:sqlite` module.
