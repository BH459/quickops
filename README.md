# QuickOps queue

Needs Node 22.13 or newer (uses the built-in `node:sqlite`).

    npm install
    npm run dev      # http://localhost:3000
    npm test
    npm run build && npm start

Data is stored in `quickops.db` (override with `DB_PATH`). It is seeded from `seed.json` on first run. Delete the database files to reset.

## API
| Route | Purpose |
|---|---|
| GET /api/agents | List agents |
| GET /api/requests | List requests with `agentId` and `reason` |
| POST /api/requests | Body: `title`, `priority`, `skill`, `effortPoints`. 201, or 400 with `errors` |
| POST /api/assignments/run | Returns `assignedCount`, `unassignedIds`, `unassigned` |

## Status
- Screenshot: ![Dashboard Image](image.png).