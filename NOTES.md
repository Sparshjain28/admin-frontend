# admin-frontend: Notes

Staff panel for admin.finonest.com, sales.finonest.com and ops.finonest.com (one code, the address decides the portal).
Newest entry on top.

**Local run:** `npm run dev` talks to the live backend unless `FINONEST_DEV_PROXY_TARGET` is set to a local one. Open `http://admin.localhost:<port>` or `http://sales.localhost:<port>`; plain `localhost` shows 404.

### 2026-12-23 - DSA profile: missing details filled in, PAN name, no Payouts link for a sales manager

- **What:**
  - When the profile itself has no address, gender or readable Aadhaar digits, the page now shows them from the Aadhaar record or the DSA application, which the same answer (`GET /brokers/dsa/:id/profile`) already carries (`fillFromRecords`). Display only: nothing is saved or marked as verified. The progress numbers count these too.
  - A profile whose address was only inside the Aadhaar record opened as a blank page. It opens now.
  - The PAN card at the top shows the PAN name for people approved through the DSA onboarding too.
  - Performance page: only an admin gets the "View payouts" link, because `/payouts` does not open for a sales manager.
- **Files:** `src/pages/DsaProfile.tsx`, `src/pages/DsaPerformance.tsx`.
- **Why:** since 2026-12-03 people who upload photos of their cards get only PAN and bank copied to the profile on approval, so their address stayed empty. Sharad asked to map the existing data in the panel and leave the backend alone.
- **Limit:** a sales manager who did not invite the person does not receive the application, so its address is not shown to them.
- **Verify:** run locally with made-up people (four cases) as admin and as sales manager. Build passes; type errors (69) and failing tests (2) are the same as on `main`.
- **Pending:** pushed to `main` on 2026-12-23. Check on the live panel after the deploy.

### 2026-12-23 - DSA Management: Type column and Advisor filter

- **What:** new **Type** column after Contact: "Individual / Advisor", "Business DSA" (with the business type in small text below), "Individual DSA", or "-" for an older DSA without an approved application. New **Advisor** filter next to Needs Mapping. The mobile card shows the type too.
- **Files:** `src/pages/BrokerManagement.tsx`.
- **Why:** asked by Sharad: people who report straight to a sales manager are now in this list and must be easy to tell apart.
- **Needs:** `dsa_type` and `business_type` from `GET /brokers/dsa-team` (App-backend `3ac328b`). Without them the column shows "-" and Advisor shows 0.
- **Verify:** run locally with made-up people as admin and as sales manager, desktop and mobile. Production build passes. Type errors (69) and failing tests (2, `bankSubcategories.test.ts`) are the same as on `main`.
- **Pending:** pushed to `main` on 2026-12-23. After the deploy, check the column and the filter on the live admin and sales panels.
