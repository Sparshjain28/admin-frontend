# admin-frontend: Notes

Staff panel for admin.finonest.com, sales.finonest.com and ops.finonest.com (one code, the address decides the portal).
Newest entry on top.

**Local run:** `npm run dev` talks to the live backend unless `FINONEST_DEV_PROXY_TARGET` is set to a local one. Open `http://admin.localhost:<port>` or `http://sales.localhost:<port>`; plain `localhost` shows 404.

### 2026-12-23 - DSA Management: Type column and Advisor filter

- **What:** new **Type** column after Contact: "Individual / Advisor", "Business DSA" (with the business type in small text below), "Individual DSA", or "-" for an older DSA without an approved application. New **Advisor** filter next to Needs Mapping. The mobile card shows the type too.
- **Files:** `src/pages/BrokerManagement.tsx`.
- **Why:** asked by Sharad: people who report straight to a sales manager are now in this list and must be easy to tell apart.
- **Needs:** `dsa_type` and `business_type` from `GET /brokers/dsa-team` (App-backend `3ac328b`). Without them the column shows "-" and Advisor shows 0.
- **Verify:** run locally with made-up people as admin and as sales manager, desktop and mobile. Production build passes. Type errors (69) and failing tests (2, `bankSubcategories.test.ts`) are the same as on `main`.
- **Pending:** pushed to `main` on 2026-12-23. After the deploy, check the column and the filter on the live admin and sales panels.
