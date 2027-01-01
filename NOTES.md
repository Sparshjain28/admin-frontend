# admin-frontend: Notes

Staff panel for admin.finonest.com, sales.finonest.com and ops.finonest.com (one code, the address decides the portal).
Newest entry on top.

**Local run:** `npm run dev` talks to the live backend unless `FINONEST_DEV_PROXY_TARGET` is set to a local one. Open `http://admin.localhost:<port>` or `http://sales.localhost:<port>`; plain `localhost` shows 404.

### 2027-01-01 - CV and Tractor: the guarantor's credit report, on the guarantor's own OTP

- **What:** after the customer's OTP and report, the guarantor's report is taken too, on an OTP to the guarantor's own phone typed in by the agent (`src/components/GuarantorConsentOtp.tsx`, reason `AGENT_OVERRIDE`). The agent can go on without it; it then goes for review. Tractor: only when there is a guarantor.
- **Consent record:** the guarantor's consent is recorded against the guarantor's own mobile and PAN. The customer's consent is never used for the guarantor's report.
- **Why:** asked by Sparsh, with Sanam. This replaces the entry of 2026-12-31 below.
- **Files:** `src/pages/cv/`, `src/pages/tractor/`, `src/components/GuarantorConsentOtp.tsx`, `src/components/OtpVerification.tsx`, `src/lib/cv/rules.ts`. No backend change.
- **Pending:** a check on staging with a real guarantor's phone.

### 2026-12-31 - Commercial Vehicle: OTP only for the customer, not for the guarantor

- **What:** one OTP (or WhatsApp link), to the customer. The guarantor gets none, and the application goes on without it.
- **Because of that:** no credit report is taken for the guarantor, who has not given consent. Their score shows "Not taken" on the review and on the loan page. PAN, address, income, relationship and documents of the guarantor are still needed, and so are the own-house and same-city rules.
- **Why:** asked by Sanam. This replaces "one report for each person" in the entries below.
- **Files:** `src/pages/cv/`, `src/lib/cv/rules.ts`, `CvLoanDetails.tsx`. No backend change.
- **Verify:** the partner app's staging code in a browser at phone size, against the local test backend: Purchase from start to submit with one OTP; the only SMS and the only bureau call were for the customer. CV tests, type check and build pass.
- **Pending:** goes to `staging` with this commit, not to `main`.

### 2026-12-31 - Commercial Vehicle form: made simple for a new person, and checked with the real backend code

- **Why:** a new employee must be able to fill a CV case by asking the customer simple questions.
- **What:** each question has the words to say, in Hinglish, under it. Step 1 opens one part at a time (vehicle, customer, customer's work, guarantor). A "Still needed before you go on" list names whose answer is missing. City and state come from the pincode, the vehicle value comes after the kilometres, the guarantor's address can be copied, the credit report has a short summary in plain words, and expired papers and challans are shown.
- **When a service does not answer:** the form says so and offers Try again or Go on without it; the missing answer goes to our team as a review point. A report of another PAN, or one older than 90 days, is not used.
- **Fixed:** a private car could go past step 1 while its RC was loading; another PAN kept the first person's address; the vehicle value was not asked for when Next was pressed with Enter or from a draft.
- **Changed rule:** the guarantor's email is now optional.
- **Files:** `src/pages/cv/`, `src/lib/cv/`.
- **Verify:** 43 CV tests pass; 237 of 239 in all, the same 2 `bankSubcategories` tests fail as before; type errors 73 as before; production build OK. In a browser: Purchase and Refinance from start to submit, draft reopened, each service failing, a report of another person, an upload cut halfway (one application, all files saved).
- **Not checked:** real PAN, OTP SMS, WhatsApp, credit report and valuation answers (this computer has no keys for them), a real RC answer (no paid lookup was made), the live database, a real login. The backend was the real code on a throwaway local database; the outside services were stand-ins that also answered with errors.
- **Pending:** goes to `staging` with this commit, not to `main`. Deploy App-backend first (this form needs its new answers).

### 2026-12-31 - Commercial Vehicle Loan: full Add Lead flow

- **What:** Commercial vehicle opens its own form (`/add-lead?car=cv`) instead of "coming soon": used vehicle with an RC, Purchase or Refinance, one applicant and one guarantor. Steps: lead, contact and vehicle, profile, credit reports (one for each person), lenders, documents, review.
- **Rules:** an applicant in a rented house needs a guarantor with an own house in the same city. No credit history is not a failure. Lenders show "Manual review", with no amount, rate or approval, because no CV lender rules exist yet. A missing value or report is listed as a review reason.
- **Business and usage list:** `src/lib/cv/businessUsageMaster.json` (V1.1, as given). Rules without screens: `src/lib/cv/rules.ts`.
- **Drafts and Apply again:** a link to a saved CV lead that does not name the product is sent to the CV form, so it is not opened as Used Car.
- **Loan page:** Vehicle Info shows a Commercial Vehicle card (guarantor, profile, use, deal and margin, running loan, review reasons). A CV never takes another product's rate.
- **Files:** `src/pages/cv/`, `src/lib/cv/`, `src/pages/LoanDetail/CvLoanDetails.tsx` (new); `App.tsx`, `AddLead.tsx`, `ChooseLoanProduct.tsx`, `LoanSelection.tsx`, `LoanDetail.tsx`, `VehicleTab.tsx`, `MobileDashboard.tsx`, `MobileLoansWorkflow.tsx`, `rides.ts`, `caseTypeRules.ts`, `unsavedLead.ts`; `PartnerLeadPages.tsx` (the success card was cut off on a phone).
- **Verify:** 38 new tests pass; the 2 failing `bankSubcategories` tests and the 73 type errors are the same as before; production build OK. In a browser at laptop and phone size: Purchase, Refinance and Apply again up to submit, draft after a refresh, a failed upload, a double click on Submit (one application).
- **Not checked:** the real backend, a real login, real PAN / RC / bureau / valuation answers. Everything was tried against a fake local backend with made-up details.
- **Pending:** goes to `staging` with this commit, not to `main`. Deploy App-backend first: the older backend offers used car lenders for a commercial vehicle. Turn on CV/CE Purchase / Refinance for each lender and its branches, or the lender step stays empty. Product team to give: lender rules, final document list, chassis/body valuation, ranking, CV payout rates.

### 2026-12-30 - Used Car Add Lead: same look as field staging on laptop, tablet and phone (UI only)

- **What:** the Used Car Add Lead screens now match field staging (commit 70cba68): phone/tablet look for steps 1-7 with the road bar, laptop step layouts, credit report filters and month-by-month grid, CIBIL dial, lender colours from logos, View charges popup in the lender's colour, not-eligible card with remarks + Continue.
- **How:** 3-way merge of field's changes onto admin, so admin's own work stays: TL loan_ops override, manual landmark/pincode, date normalising, reapply-by-ID security fix, and the staff `sessionReady` wait before lender/vehicle calls (all 68 admin-only AddLead lines checked present).
- **Route (`App.tsx` `AddLeadRoute`):** laptop as before. Phone/tablet: New Car link -> earlier New Car form (unchanged); every other Add Lead link -> `car=used` in the new look (before: the earlier phone form).
- **Not brought:** field's customer consent link feature (Sparsh, 29 Dec: WhatsApp consent link, public consent page, step-1 lock) - Sharad chose UI only; admin keeps the OTP consent popup. Field's menu/dashboard/EMI/pop-up changes are not part of this.
- **Removed:** 10 unused files in `src/components/add-lead-mobile/` (DickeyGauge, DocUploadCard, JourneyCard, LenderCard, OptionCards, PrefixedInput, ResultBox, ReviewSection, SubmitSuccess, VehicleSnapshot); old phone screens inside `AddLead.tsx` and the old lender page in `LinkLoanFinderStep.tsx` (never reached now); `partnerHeader` is required; the lender test passes it.
- **Checked:** types 76 -> 73, lint not worse except 3 fast-refresh warnings in PartnerLenderCard, tests 191/193 (the same 2 bankSubcategories failures as clean staging), production build OK.

### 2026-12-29 - DSA application: Signed Offline (staging only)

- **What:** the agreement card has **Signed Offline** next to Send Agreement: upload the signed PDF, fill in the details, check everything next to the PDF, then save. Until approval it is **Edit Offline Details**; an approved one without its scan shows **Add Signed Copy**. The badge says "Signed offline" instead of "eSigned via Aadhaar", with the recorded details under it.
- **Schedule 1:** after the upload the date, place and signer name are read from the signed copy, filled in and locked. A value from a scan that the backend could not confirm stays open for a correction; if nothing can be read, all are typed. Stamp and witnesses are optional; that section is closed until it is clicked, and opens by itself when something in it is wrong.
- **New look, and Finonest's signatory is locked:** white form with one upload area, the details from the agreement together (what is read from the PDF is plain text with a lock), reasons to click or type, stamp and witnesses closed, buttons always in view. "Signed for Finonest" now comes from the signed copy as well. The chosen file is forgotten when the form closes: opening Edit right after saving read two files at once and showed nothing.
- **Files:** `src/pages/dsa/OfflineAgreementDialog.tsx` (new), `src/pages/DsaApplications.tsx`, `src/pages/dsa/dsaFiles.ts`, `src/pages/dsa/dsaConfig.ts`, `src/pages/dsa/AgreementPdfViewer.tsx`.
- **Same day:** the board resolution upload and the "Where the original is kept" field of the first version are removed (Sharad did not want them). When the server cannot be reached, DSA files and agreements now say "Could not connect. Please check your internet connection and try again." instead of the browser's "Failed to fetch".
- **Needs:** the backend with `POST /dsa-applications/:id/agreement/offline` and `.../offline/read`. With an older backend the button does not show.
- **Why:** asked by Sharad.
- **Verify:** opened in a browser against a local test backend (laptop and phone width): errors, upload, check screen, save, edit. Build passes; type errors and failing tests are the same as before.
- **Pending:** a check on staging, then `main` when Sharad says so.

### 2026-12-29 - Add Lead: customer details no longer kept in browser storage (VAPT)

- **Before:** while the first page of Add Lead was filled, the form (mobile, PAN, vehicle number, income) and the full PAN / RC answers were kept as plain text in `sessionStorage` (`unsaved_lead_new`, `unsaved_lead_used`).
- **Now:** they stay in the memory of the page. The storage holds only the id of the server's draft. Details left there by the older version are removed when Add Lead opens. Sign out clears both.
- **For the user:** leaving the form and coming back still keeps it, and a saved draft still reopens after a refresh. A refresh (or a session that ran out) before Save draft / Submit Lead now empties the form, and the PAN / RC checks run again.
- **Files:** `src/lib/unsavedLead.ts`, `src/lib/api.ts` (`clearAuthStorage`). Same change in the field app (App-Frontend). No backend change.
- **Why:** VAPT finding, asked by Sharad.
- **Verify:** types (76 errors) and the 2 failing `bankSubcategories` tests are the same as before; production build OK. Production build opened at laptop size against a fake local backend with made-up details: storage empty while filling, coming back keeps the form, refresh before the draft, sign out. Not checked: a real login, the live site.
- **Pending:** goes to `main` and `staging` with this commit; live only after the deploy.

### 2026-12-28 - DSA application: the agreement's audit trail

- **What:** the agreement card has View Audit Trail and Download Audit Trail next to the signed agreement, and a line that says if it is available or not received yet (only for agreements signed on SignCare). It is also in "All documents". Shown on every screen size, like the signed agreement.
- **Files:** `src/pages/DsaApplications.tsx`.
- **Why:** asked by Sharad.
- **Verify:** build passes, type errors and failing tests are the same as on `main`; the card was rendered in a temporary test. Not opened in a browser.
- **Pending:** goes to `main` with this commit, after the same change in `App-backend`. The panels may need Deploy in the hosting panel.

### 2026-12-28 - Leads page band reaches the screen edges

- **Bug:** from 640px (big phones, tablets) the light band of the phone/tablet Leads page had empty space on the left, right and top: the phone/tablet layout pads full-bleed pages by 24px (`sm:pl-6 sm:pt-6 sm:pr-6`).
- **Fix:** `MobileLeadsWorkflow.tsx` cancels it on its own root (`sm:-mx-6 sm:-mt-6`). The layout is untouched, so Dashboard, Loans, Profile and the other full-bleed pages keep their padding.
- **Verify:** local preview at 390, 700 and 834px: band at 0px left and right, no sideways scroll; laptop list unchanged. Not pushed.

### 2026-12-28 - Phone and tablet Leads page: light design (same as the field app, 0733494)

- **Phones and tablets (<1024px):** `LeadsList.tsx` picks the laptop list only from 1024px (`useIsDesktop`); tablets get the card page too, cards in two columns (`useIsTablet`).
- **`MobileLeadsWorkflow.tsx` (this portal's own version, its filter sheet, error state and infinite scroll kept):** one light band with back, filter (dark when filters are on), "My Leads", search with the orange +, Loans/Drafts switch (active teal); filter sheet in the same colours. Cards: initials instead of the cartoon avatar from an outside image service (that link carried the customer's name), amount and a coloured status pill (now also Rework, Cancelled), the stage road (`add-lead-mobile/StageRoad.tsx`, copied from the field app), RC number · model for used cars, then lender · product and date without labels; drafts show "Draft lead" / "Saved draft" and RC · phone. Card tap still expands (Remarks, Connect with Customer, View Detail / Continue).
- **Data:** the same `/loans`, `/leads`, `/loan-drafts` calls; no backend change. Laptop list unchanged.
- **Verify:** no new type or lint errors (the `api.get<LoanPage>` type error and the lint counts are the same as before); local preview (staging, read-only) at 390, 834 and 1280px, filter sheet opens.

### 2026-12-28 - Drafts: a new car shows brand, model and variant (laptop and phone)

- **Before:** a new car draft had a dash under Vehicle No. on the laptop, and only "New Car" on the phone card.
- **Now:** laptop Pending Leads: brand + model with the variant under it, in place of the vehicle number. Phone Drafts tab: the same in one line under the mobile number. A draft saved before the car was picked keeps the dash. Used car drafts are unchanged.
- **Files:** `src/pages/LeadsList.tsx` (laptop table), `src/components/MobileLeadsWorkflow.tsx` (Drafts tab); both use the existing `newCarName`. Same change in the field app.
- **Needs the backend first:** `GET /leads` with `maker_name`, `maker_model`, `model_variant_name` (App-backend `0053a84`, pushed to `staging` and `main` on 2026-12-28; not checked whether it is deployed). Without it nothing breaks, the dash stays.
- **Why:** asked by Sharad.
- **Verify:** types (76) and lint (21) same as before, tests 191 pass (same 2 old bank-subcategory failures), production build OK. Production build opened as admin with the new backend code's own answer (made-up leads, one with a very long name) at 1440 and 390px. Not checked: a real login, the live list, a real phone.
- **Pending:** Pushed to `main` on 2026-12-28 (Sharad's yes). Tablet cards of the Pending Leads page still show "Reg. Number" with a dash. A draft saved from the Create Loan page (`loan_drafts`) shows no car on the phone.

### 2026-12-28 - Laptop: Payouts, Account Payments and Loan Detail > Credit popups open above the top bar

- **Bug:** a wrapper around these popups kept them on a low layer, so the top bar (z-45) stayed on top of them, whatever their own z-index was. The consent popup was also cut to the size of its card.
- **Now (laptop only, phones and tablets unchanged):** the wrappers no longer do that, so the popups cover the whole screen and the top bar. Only CSS classes changed, no payout or payment logic.
- **Files:** `src/pages/PayoutManagement.tsx` (`lg:isolation-auto` on the page, card blur removed), `src/pages/LoanDetail/CreditTab.tsx` (blur only below laptop size), `src/components/ConsentModal.tsx` (`!mt-0`: the report box pushed the popup 16px down), `src/pages/AccountPayments.tsx` (`lg:z-auto`).
- **Rule for later:** `isolate`, `backdrop-blur`, `transform` or `relative z-…` on a page wrapper traps every popup inside it. Avoid them on laptop, or use `createPortal`.
- **Why:** asked by Sharad after the Credit Reports popup fix.
- **Verify:** type errors (76) and lint same as before, tests 177 pass (same 2 old bank-subcategory failures), production build OK. Opened as admin with made-up data at 1440x700: "Delete All" in Account Payments and the consent popup cover the whole screen and close; before the fix the top bar was above Delete All. Not checked: a real login, phones, the sales and ops portals, the other Payouts and Account Payments popups one by one (their layer was measured). Pushed to `main` on 2026-12-28.

### 2026-12-28 - Pending Leads (laptop drafts): Case Type is shown

- **Before:** the laptop draft list had no case type, so a new car draft was only a dash under Vehicle No.
- **Now:** a Case Type column: "New Car (Purchase)", "Used Car (Purchase)", "Used Car (Refinance)", "Used Car (BT/Top-up)", the same words for every spelling it is saved in. Another type is shown as saved, a missing one as a dash. Below 1280px it sits under the vehicle number instead, because a column pushed "Continue" off the screen.
- **Files:** `src/pages/LeadsList.tsx` (laptop table only), `src/lib/caseTypeRules.ts` (`caseTypeName`, with tests). No backend change: `/leads` already sends the case type. Same change in the field app.
- **Why:** asked by Sharad.
- **Verify:** types (76) and lint (15) same as before, tests 191 pass (same 2 old bank-subcategory failures), production build OK. Production build opened as admin with made-up drafts at 1024, 1280 and 1440px (at 1024px the table scrolls sideways a little, as it did before). Not checked: a real login, the live list.
- **Pending:** Pushed to `main` on 2026-12-28 (Sharad's yes). Tablet cards of this page have no case type. (Brand, model and variant in the drafts: done, see the "Drafts: a new car shows brand, model and variant" entry.)

### 2026-12-28 - Credit Reports (laptop): the report popup closes again

- **Bug:** the close button (X) of the Credit Report popup did nothing. The popup was on layer 40 and the new top bar is on layer 45, so the bar covered the button and took the click. On short screens the back arrow of New Report was covered too. Clicking outside never closed the report; that was not built.
- **Now:** both popups are above the top bar (z-50). The report also closes on a click outside it or Escape (not while the consent popup is open over it). New Report still ignores outside clicks, so typed details are not lost.
- **Files:** `src/pages/StandaloneCreditReports.tsx`. No backend change. Same fix in the field app.
- **Why:** reported by Sharad.
- **Verify:** type errors (76) and lint same as before, tests 177 pass (same 2 old bank-subcategory failures), production build OK. Production build opened as admin with made-up data at 1440x904 and 1440x700: X, outside click and Escape close the report. Not checked: a real login, the sales and ops portals, phones.
- **Pending then, fixed the same day (see the "popups open above the top bar" entry):** other popups also open under the top bar, because a wrapper around them traps them: Payouts (`PayoutManagement.tsx`: `isolate` on the page, `lg:backdrop-blur-md` on the card), Account Payments (`AccountPayments.tsx`: `z-10` on the page) and the consent popup in Loan Detail > Credit (`LoanDetail/CreditTab.tsx`: `backdrop-blur-md`, read in code only). Not committed.

### 2026-12-28 - New car leads: right product, and brand + model + variant in the listing (same as the field app)

- **Phone Leads page:** the Product line was "USED CAR" for every lead (it read `product_type`, which the server never sends). It comes from the saved case type now, in Loans and Drafts.
- **Listing (new car loans only):** laptop loans table: brand + model with the full variant under it, Case Type "New Car (Purchase)" instead of `new_car_purchase` (also on the tablet cards). Phone card: brand, model and variant. Used car rows are unchanged.
- **Files:** `src/lib/caseTypeRules.ts` (`caseTypeLabel`, `newCarName`, with tests; same file as the field app), `src/pages/Loans.tsx`, `src/components/MobileLeadsWorkflow.tsx`.
- **Where:** worktree `Websites/admin-frontend-newcar-listing`, branch `feat/newcar-listing`, on `37078fb`.
- **Why:** asked by Sharad.
- **Verify:** type errors (76) and lint same as `main`, tests 177 pass (same 2 old bank-subcategory failures), production build OK. Opened at 1440px and 390px with a fake backend (made-up rows). Not checked: a real admin / sales / ops login, tablet cards. Pushed to `main` on 2026-12-28 (Sharad's yes).
- **Not included:** the Ops leads page (`OperationsLeads.tsx`) and the Excel export.

### 2026-12-28 - Phone and tablet home from the field app (37218bf + b2ee2ed)

Sharad asked for the field app's new phone/tablet home here too (an exception to "admin gets laptop-only changes").
- **Phone home** (`MobileDashboard.tsx`, replaces the Nov-27 one, shown inside the earlier Dashboard on phones): payout / disbursed cards (swipe in any direction), six ride cards incl. Other Loan (coming soon, chained number plate), pit stop tools, on the road; no mobile number under the name; Latest Offers removed. The name shown is the user's name (this portal has no firm names).
- **Search** beside the bell (`TopBarSearch` exported with `variant="tile"`, `fill`, `onExpandedChange`): drafts and leads by name, mobile or RC; on phones it fills the row and the greeting and name step aside. Pages are still searched only in the laptop top bar.
- **Rides:** New Car opens `/add-lead?case_type=new_car_purchase`; Used Car opens `/loans` with state `{ view: "lenders" }`, which shows the Used Car Loan page (Add New Lead + lenders) straight away (`MobileLoansWorkflow.tsx` skips its Used/New step) and on tablets too (`pages/Loans.tsx`).
- **Tablet home** (768-1023px, `App.tsx` `DashboardHome`): only admin, manager and sales manager (the laptop new-dashboard roles); other roles keep the earlier dashboard.
- **Bottom bar** (`MobileBottomNav.tsx`, every phone/tablet page): the field app's design (tyre menu button, bigger on tablets) with this portal's tabs kept (Accountant → /ops/leads, Loan Ops → Add Lead + /loan-ops/dashboard, Ops team → /ops/dashboard).
- **Also:** `useIsTablet` (`use-mobile.tsx`), `isIndividualExecutiveUser` (`lib/auth.ts`, typed without `any`), plate popup CSS (`index.css`, `sonner.tsx`; laptop popups unchanged), `mobile-home/` MetricStack, RideTypeCard, PitStopToolTile, OnTheRoadCard and six images from the field app.
- **Verify:** type check (no new errors), lint (no new errors), tests (2 old bank-subcategory failures, same as main), production build with `VITE_API_URL=/api`; local preview (staging, read-only proxy) at 390px and 834px. Not checked: Accountant / Loan Ops / Ops logins, real devices. Staging lender logos 404 (files missing on the staging server).

### 2026-12-28 - Small fixes (same as the field app, 717e9c2)

- **Back / Edit keeps the step in the URL:** `backToStep()` in `AddLead.tsx` for every Back, Edit, "Credit report", "Vehicle value" and "Change lender" jump and the mobile back; a reload now opens the step on screen.
- **Debug logs removed:** the five `console.log("[RC-SOURCE] …")` calls in the laptop `AddLead.tsx` (vehicle maker, model, owner name in the browser console). The phone / new car form in `design-before/` still has its own.
- **Trend note:** the dashboard "Disbursal trend" subtitle says how many disbursed loans have no disbursal date and are not on the graph.
- **Verify:** type errors 76 as before (none in these files), lint same, tests 163 pass (same 2 old failures), build passes with no source maps. Not seen on screen.
- **Pending:** pushed to `main` on 2026-12-28 (Sharad asked).

### 2026-12-26 - Used car Add Lead and dashboard graph fixes (same as the field app)

- **What (laptop only):**
  - After the credit report consent (OTP, cached report or consent already given) the form goes straight to step 2 (vehicle details); "Submit Lead" is no longer needed twice. Without the RC it stays on step 1 for the RC photos.
  - "Existing auto loans" list no longer shown on step 1.
  - Left "Customer verification" panel is only as tall as its content (no spread-out rows).
  - Customer profile step: fields three a row; "Check before continuing" notice removed.
  - Dashboard "Disbursal trend": pointing at a month shows its total, amount disbursed that month and loan count; latest month by default; the fixed "₹0.0 L" label is gone.
- **Files:** `src/pages/AddLead.tsx`, `src/components/CustomerVerificationAside.tsx`, `src/pages/DsaPartnerDashboard.tsx` (taken from the field app commits 2924672 and 232edf8).
- **Not taken:** the field app's Loan Documents list hiding for DSA / BM / TL / Executive (those roles do not use this portal).
- **Verify:** type errors same as before (76, none in these files), lint same, tests 163 pass (same 2 old failures in bankSubcategories), build passes with no source maps. Seen locally as Admin: graph hover (Oct), step 1 panel. OTP flow not run end to end.
- **Pending:** pushed to `main` on 2026-12-26 (Sharad asked). Not checked live after deploy, nor with Sales Manager, Manager or Loan Ops logins.

### 2026-12-26 - Laptop redesign from the field app (top bar, used car Add Lead, dashboard look)

- **What (laptops and desktops, 1024px and up only):**
  - **Top bar** replaces the sidebar: the same menu and the same role, permission and page-access rules (`useNavItems` in `DashboardLayout.tsx`, now the one place for the menu). The first 4 headings are tabs, the rest go into **More** with their headings. The profile menu keeps the role switch. The logo goes to the user's own dashboard.
  - **Search box** in the top bar finds the menu's pages (from 2 letters), and drafts and leads (from 3).
  - **Used car Add Lead:** "Choose a loan product", then the field app's new steps (customer verification, credit report, lenders with approval chance, documents). **Loan Ops** must pick the sourcing member in the "map this lead to someone else" panel of step 1 (list from `/users/my-team/hierarchy`, as before); other staff can still map a lead to someone.
  - **Dashboard (admin, manager, sales manager):** the field app's new dashboard (`DsaPartnerDashboard`), with the data the API gives these roles, to try it out. The earlier dashboard with its charts and manager filter stays on phones and tablets; Sharad decides later what to keep.
- **Not changed on purpose:** phones and tablets keep the sidebar and the earlier pages (`src/design-before/`, admin's own versions). New car keeps the earlier form on every screen. Ops, Loan Ops and Accountant dashboards are as before.
- **Files:** new `PartnerTopBar`, `Partner*` step components, `ChooseLoanProduct`, `design-before/*`, helpers from `web_app` (`approvalChance`, `caseTypeRules`, `vehicleEligibility`, `existingObligations`, `unsavedLead`); changed `App.tsx` (`AddLeadRoute`, `LoanTypeRoute`), `DashboardLayout.tsx`, `AddLead.tsx`, `LinkLoanFinderStep.tsx` (keeps the wait-for-login rule), `Dashboard.tsx`, `Navbar`, `NotificationBell`, `ConsentModal`, `sonner`, `use-mobile`, `index.css`, small link fixes in `LeadsList`, `LeadDetail`, `Loans`. Two tests got a screen-size stub.
- **Why:** asked by Sharad: the field app's laptop redesign in the admin panel too, desktop only, without the new car UI.
- **Verify:** on `main` `264e807`: build passes, no source maps; type errors 73 before, 76 now (the 3 extra are in the field app's own Lenders step file, same there); lint same as before on changed files; tests 163 pass, the same 2 fail as on `main`. Opened locally on the staging server as Admin: top bar, More, page search, Choose product, used car step 1, new car old form, new dashboard (trend and PDD cards wait on `/api/dashboard/stats`, which fails on staging); phone size shows the earlier pages. Not checked: Loan Ops, Sales and Manager logins, steps 2 to 7 with a real customer, tablets.
- **Pending:** pushed to `main` on 2026-12-26, asked by Sharad (on top of `b4585ab`; also on branch `feat/laptop-redesign`). Not yet checked with Sales Manager, Ops or Loan Ops logins, nor live after deploy. Sharad decides later whether the new dashboard stays. Staging `/api/dashboard/stats` returns 500 (backend, also without this change).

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
