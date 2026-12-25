# admin-frontend: Notes

Staff panel for admin.finonest.com, sales.finonest.com and ops.finonest.com (one code, the address decides the portal).
Newest entry on top.

**Local run:** `npm run dev` talks to the live backend unless `FINONEST_DEV_PROXY_TARGET` is set to a local one. Open `http://admin.localhost:<port>` or `http://sales.localhost:<port>`; plain `localhost` shows 404.

### 2026-12-25 - Firm DSAs: the firm's name in the applications list, leads and loans

- **What:** the DSA applications list shows the firm with the applicant under it, and its search finds a firm by name. Lead and loan lists and details and the operations list show the firm as creator, sourcing person and assigned person. Without the new backend fields everything looks as before.
- **Not changed on purpose:** forms, team filters, Reports, PDD and folios keep the person's name: they match or save by it.
- **Files:** `src/lib/firmNames.ts` (new, same as in `web_app`), `DsaApplications.tsx` (`List`), `LeadsList`, `LeadDetail`, `Loans`, `LoanDetail`, `LoanDetail/LoanTab`, `OperationsLeads`.
- **Why:** asked by Sharad.
- **Verify:** on the latest `main` (`bbdf955`): build passes, type errors (69) and failing tests (2) are the same as before. Not opened in a browser.
- **Pending:** goes to `main` with this commit (asked by Sharad, 2026-12-25), after the same change in `App-backend`; not checked on live yet.

### 2026-12-25 - Firm DSAs: the firm's name in the heading, not the person's

- **What:** on a DSA application and on the DSA profile, a firm is now shown by its display name, with the person's name under it ("Applicant" / "Contact person"). No display name, or a display name that is just the person's own name: the business PAN, GST or Udyam name is used. Individuals look the same as before.
- **Files:** `src/pages/dsa/dsaConfig.ts` (`firmNameOf`, the one rule), `src/pages/DsaApplications.tsx` (`Detail`), `src/pages/DsaProfile.tsx`.
- **Why:** Sharad asked for the firm / display name everywhere a firm DSA is shown. Both pages already receive the firm's details, so the backend is unchanged.
- **Limit:** `users.full_name` stays the PAN name. Someone who may not see the application's details still sees the person's name on the profile.
- **Verify:** build passes; type errors (69) and failing tests (2) are the same as on `main`; both headings checked with made-up people in a render test, the name rule also on the firm applications submitted or approved so far. Not opened in a browser.
- **Pending:** goes to `main` together with the entry above.

### 2026-12-23 - DSA profile: type, photo, manager's name and details from the PAN record

- **What:**
  - Next to the name: the Type (same names and rule as the Type column of DSA Management, with the business type for a firm) and who the person reports to. The photo is shown when there is one, otherwise the initials as before.
  - Address, email and the last 4 Aadhaar digits come from the PAN record when nothing else has them. Such a field says "From PAN record, not verified". Order for the address: own profile, Aadhaar record, DSA application, PAN record; always the whole address from one source.
  - An address that does not come from the Aadhaar record is no longer marked "Verified".
- **Files:** `src/pages/DsaProfile.tsx`, `src/pages/dsa/dsaConfig.ts` (`DSA_TYPE_LABEL`, moved here), `src/pages/BrokerManagement.tsx` (uses it from there).
- **Why:** Sharad asked to show every detail that is already available. Panel only: the data comes from `GET /brokers/dsa/:id/profile` and `GET /users/:id`, the backend is unchanged.
- **Limit:** a viewer who may not read `GET /users/:id` does not see the manager's name or the "Individual / Advisor" type. An older DSA without an approved application has no type.
- **Verify:** run locally with made-up people as admin and as sales manager. Build passes; type errors (69), failing tests (2) and lint are the same as on `main`.
- **Pending:** pushed to `main` on 2026-12-23. Check on the live panel after the deploy.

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
