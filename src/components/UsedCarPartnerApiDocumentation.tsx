import { BookOpen } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const base = '/api/v2/partner/used-car-loans';
const baseFields = [
  ['first_name, last_name', 'Required', 'Customer names'],
  ['pan_number', 'Required', '10-character PAN format'],
  ['mobile', 'Required', 'Indian mobile number'],
  ['vehicle_number', 'Required', 'RC registration number'],
  ['case_type', 'Required', 'used_car_purchase, used_car_refinance, used_car_bt_topup'],
  ['income_source', 'Required', 'Salaried, Self Employed'],
  ['application_consent', 'Required', 'JSON boolean true after customer consent'],
  ['consent_id', 'Optional', 'UUID from verified POST /consent/otp/verify to attach consent and skip a second OTP'],
  ['loan_amount', 'Optional', 'Positive INR number'],
];
const conditionalFields = [
  ['Salaried', 'net_monthly_salary, salary_credit_mode', 'Required. Salary mode is Account Transfer or Cash.'],
  ['Self Employed', 'profile', 'Required. Business, CA, Doctor, Engineer, Architect, IT Freelancer, LIC Agent, Property Broker, Gig Worker, Farmer, Other Income.'],
  ['Self Employed except Farmer', 'has_office_setup, itr_available', 'Required. Yes or No.'],
  ['ITR Available = Yes', 'annual_income_itr', 'Required, positive INR number.'],
  ['CA, Doctor, Engineer, Architect', 'practice_experience', 'Required, whole years 0–99.'],
  ['Other Income', 'other_income_type', 'Required, profession.'],
  ['Farmer', 'agriculture_land_ownership, dairy_income, jamabandhi_available', 'Required. Dairy income and Jamabandhi are Yes or No.'],
  ['Farmer with Dairy Income = Yes', 'number_of_cattles', 'Required, positive whole number.'],
];

const commonExample = {
  first_name: 'Test', last_name: 'Applicant', pan_number: 'ABCDE1234F', mobile: '9000000000',
  vehicle_number: 'RJ14AB1234', case_type: 'used_car_purchase', application_consent: true,
};

function Example({ label, value }: { label: string; value: unknown }) {
  return <div className="space-y-1"><p className="text-sm font-medium">{label}</p><pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 text-xs">{JSON.stringify(value, null, 2)}</pre></div>;
}

export default function UsedCarPartnerApiDocumentation() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg"><BookOpen size={18} /> Used Car V2 API documentation</CardTitle>
        <CardDescription>Use these endpoints from your website backend with a scoped partner key issued for the configured environment.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 text-sm">
        <section className="space-y-2">
          <div className="flex flex-wrap items-center gap-2"><Badge>GET</Badge><code className="break-all">{base}/auth/check</code></div>
          <p>Required scope <code>used_car:auth:read</code>. Pass <code>Authorization: Bearer &lt;PARTNER_API_KEY&gt;</code>. A successful response contains your partner ID, environment, scopes and expiry.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>POST</Badge><code className="break-all">{base}/pan/verify</code></div>
          <p>Required scope <code>used_car:lead:write</code>. Verifies a 10-character PAN and returns the holder name and DOB (cache-first, paid quota only on cache miss). Only <code>pan_number</code> is accepted in the JSON body.</p>
          <div className="grid gap-3 lg:grid-cols-2">
            <Example label="Request" value={{ pan_number: 'ABCDE1234F' }} />
            <Example label="200 Verified" value={{ success: true, requestId: '<request-reference>', pan_verified: true, pan_masked: '******234F', full_name: 'Example Applicant', first_name: 'Example', last_name: 'Applicant', dob: '1995-05-10', from_cache: true }} />
          </div>
          <p>Handle 400 <code>INVALID_PAN_INPUT</code>, 404 <code>PAN_NOT_FOUND</code>, 409 <code>PAN_VERIFY_IN_PROGRESS</code>, 415 <code>UNSUPPORTED_CONTENT_TYPE</code>, 429 <code>PAN_QUOTA_EXCEEDED</code> or <code>RATE_LIMITED</code>, and 503 <code>PAN_SERVICE_UNAVAILABLE</code>.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>POST</Badge><code className="break-all">{base}/consent/otp/send</code></div>
          <p>Required scope <code>used_car:bureau</code>. Starts the OTP-first pre-lead flow without creating a CRM lead yet. Send only <code>mobile</code> and <code>bureau_consent: true</code>.</p>
          <div className="grid gap-3 lg:grid-cols-2">
            <Example label="Request" value={{ mobile: '9000000000', bureau_consent: true }} />
            <Example label="201 Created" value={{ success: true, requestId: '<request-reference>', consent_id: '<consent-uuid>', otp_status: 'sent', otp_sent: true, otp_expires_at: '<ISO-8601 UTC expiry>' }} />
          </div>
          <p>OTP validity is 180 seconds with a 60-second resend cooldown. Handle 400 <code>INVALID_CONSENT_OTP_INPUT</code> or <code>INVALID_MOBILE</code>, 409 <code>OTP_SEND_IN_PROGRESS</code>, 429 <code>OTP_RESEND_COOLDOWN</code> or <code>OTP_RATE_LIMITED</code>, and 503 <code>OTP_DELIVERY_FAILED</code>.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>POST</Badge><code className="break-all">{base}/consent/otp/verify</code></div>
          <p>Required scope <code>used_car:bureau</code>. Verifies the 6-digit OTP for a pre-lead consent challenge. Max 5 attempts per challenge. Keep the returned <code>consent_id</code> for <code>/consent/cibil</code>, <code>/consent/vehicle</code> and <code>POST /leads</code>.</p>
          <div className="grid gap-3 lg:grid-cols-2">
            <Example label="Request" value={{ consent_id: '<consent-uuid>', otp: '123456' }} />
            <Example label="200 Verified" value={{ success: true, requestId: '<request-reference>', consent_id: '<consent-uuid>', otp_verified: true, consent_status: 'verified', already_verified: false, verified_at: '<ISO-8601 UTC timestamp>', consent_valid_until: '<ISO-8601 UTC expiry>' }} />
          </div>
          <p>Handle 400 <code>INVALID_OTP_INPUT</code> or <code>INVALID_OTP</code> (includes <code>remaining_attempts</code>), 409 <code>OTP_NOT_AVAILABLE</code> or <code>OTP_VERIFICATION_IN_PROGRESS</code>, 410 <code>OTP_EXPIRED</code> or <code>CONSENT_EXPIRED</code>, and 429 <code>OTP_ATTEMPTS_EXCEEDED</code>.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>POST</Badge><code className="break-all">{base}/consent/cibil</code></div>
          <p>Required scope <code>used_car:bureau</code>. Fetches a minimal pre-lead CIBIL summary plus deduped email and address options under a verified <code>consent_id</code>. Exact 4 keys are required; the first call permanently binds <code>consent.pan</code> (must match <code>POST /leads</code>). Never returns raw bureau XML, tradelines, DOB, PAN or mobile.</p>
          <div className="grid gap-3 lg:grid-cols-2">
            <Example label="Request" value={{ consent_id: '<consent-uuid>', pan_number: 'ABCDE1234F', first_name: 'Example', last_name: 'Applicant' }} />
            <Example label="200 Bureau summary" value={{ success: true, requestId: '<request-reference>', consent_id: '<consent-uuid>', credit_score: 750, no_hit: false, bureau_status: 'fetched', email_options: ['applicant@example.com'], address_options: ['Example Address, Jaipur'], from_cache: true, consent_valid_until: '<ISO-8601 UTC expiry>', fetched_at: '<ISO-8601 UTC timestamp>' }} />
          </div>
          <p>Handle 400 <code>INVALID_BUREAU_INPUT</code> or <code>INVALID_PAN_INPUT</code>, 403 <code>CONSENT_REQUIRED</code>, 409 <code>CONSENT_NOT_AVAILABLE</code>, <code>LEAD_DETAILS_CHANGED</code> or <code>BUREAU_FETCH_IN_PROGRESS</code>, 410 <code>CONSENT_EXPIRED</code>, 429 <code>BUREAU_QUOTA_EXCEEDED</code>, and 503 <code>BUREAU_UNAVAILABLE</code>.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>POST</Badge><code className="break-all">{base}/consent/vehicle</code></div>
          <p>Required scope <code>used_car:vehicle</code>. Pre-lead RC + IDV lookup bound to a verified <code>consent_id</code> and permanently locked to one registration number (anti-scraping). Returns masked owner name, server-computed <code>owner_name_match</code> (when PAN is already bound via <code>/consent/cibil</code>), ownership type, category/permit fields and <code>is_taxi</code>. Raw owner name, engine number and chassis number are never exposed.</p>
          <div className="grid gap-3 lg:grid-cols-2">
            <Example label="Request" value={{ consent_id: '<consent-uuid>', vehicle_number: 'RJ14AB1234' }} />
            <Example label="200 Vehicle summary" value={{ success: true, requestId: '<request-reference>', consent_id: '<consent-uuid>', vehicle_number: 'RJ14AB1234', maker_name: 'Example maker', maker_model: 'Example model', variant_name: 'Example variant', fuel_type: 'Petrol', registration_date: '2022-01-01', manufacturing_date: '2021-12', owner_count: 1, ownership_type: 'First Owner', owner_name_masked: 'E**** O****', owner_name_match: true, vehicle_category: 'LMV', vehicle_category_description: 'Motor Car(LMV)', vehicle_class: 'Motor Car', permit_type: null, is_taxi: false, vehicle_age: 4, idv_value: 450000, financed: false, financer: null, vehicle_status: 'fetched', from_cache: true, fetched_at: '<ISO-8601 UTC timestamp>' }} />
          </div>
          <p>Handle 400 <code>INVALID_VEHICLE_INPUT</code> or <code>VEHICLE_NUMBER_MISSING</code>, 403 <code>CONSENT_REQUIRED</code>, 404 <code>VEHICLE_NOT_FOUND</code>, 409 <code>CONSENT_NOT_AVAILABLE</code>, <code>LEAD_DETAILS_CHANGED</code> (second RC on same consent) or <code>VEHICLE_FETCH_IN_PROGRESS</code>, 410 <code>CONSENT_EXPIRED</code>, 429 <code>VEHICLE_QUOTA_EXCEEDED</code>, and 503 <code>VEHICLE_LOOKUP_UNAVAILABLE</code>.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>POST</Badge><code className="break-all">{base}/leads</code></div>
          <p>Required scope <code>used_car:lead:write</code>. New leads use the configured CRM owner. After saving the lead, the backend requests a bureau consent OTP on the submitted mobile. Show the customer the bureau request before submitting. PAN, RC and OTP verification are separate steps.</p>
          <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 text-xs">{'Authorization: Bearer <PARTNER_API_KEY>\nContent-Type: application/json\nIdempotency-Key: <UNIQUE_REQUEST_ID>'}</pre>
          <h3 className="font-semibold">Common fields</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] border-collapse text-left text-xs">
              <thead><tr className="border-b"><th className="p-2">Field</th><th className="p-2">Requirement</th><th className="p-2">Accepted value</th></tr></thead>
              <tbody>{baseFields.map(([field, requirement, value]) => <tr className="border-b" key={field}><td className="p-2 font-mono">{field}</td><td className="p-2">{requirement}</td><td className="p-2">{value}</td></tr>)}</tbody>
            </table>
          </div>
          <h3 className="font-semibold">Conditional income fields</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[550px] border-collapse text-left text-xs">
              <thead><tr className="border-b"><th className="p-2">Condition</th><th className="p-2">Fields</th><th className="p-2">Validation</th></tr></thead>
              <tbody>{conditionalFields.map(([condition, fields, validation]) => <tr key={condition} className="border-b align-top"><td className="p-2">{condition}</td><td className="p-2 font-mono break-all">{fields}</td><td className="p-2">{validation}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <Example label="Salaried request (synthetic values)" value={{ ...commonExample, income_source: 'Salaried', net_monthly_salary: 45000, salary_credit_mode: 'Account Transfer' }} />
            <Example label="Self Employed request (synthetic values)" value={{ ...commonExample, income_source: 'Self Employed', profile: 'Business', has_office_setup: 'Yes', itr_available: 'Yes', annual_income_itr: 850000 }} />
          </div>
          <Example label="201 Created" value={{ success: true, requestId: '<request-reference>', lead_id: '<lead-public-uuid>', reference: 'UCLP-002', status: 'new', replayed: false, otp_status: 'sent', otp_sent: true, otp_expires_at: '<ISO-8601 UTC expiry>' }} />
          <p>When passing a verified pre-lead <code>consent_id</code> (requires <code>used_car:bureau</code> scope), the mobile (and PAN if already locked) must match; the backend attaches the consent, skips sending a second OTP, and returns <code>otp_verified: true</code>, <code>consent_status: "verified"</code> and <code>consent_valid_until</code>.</p>
          <p>OTP validity is 180 seconds. On creation, <code>otp_status</code> may be <code>sent</code>, <code>pending</code>, <code>delivery_failed</code> or <code>rate_limited</code>. Retries report the current delivery, verification or consent status. A saved lead still returns HTTP 201 when delivery is unsuccessful. Use a controlled test mobile when exercising the live SMS gateway.</p>
          <p>A retry with the same partner, Idempotency-Key and same normalized request returns the existing lead and current OTP status with HTTP 200 and <code>replayed: true</code>. Retries send no additional OTP. Different input with the same key returns 409. Use a new Idempotency-Key for a new application.</p>
          <h3 className="font-semibold">Response codes</h3>
          <ul className="grid gap-1 sm:grid-cols-2 text-xs">
            <li>400 — missing or invalid fields</li><li>401 — missing or invalid API key</li>
            <li>403 — insufficient permission or disabled partner</li><li>409 — idempotency conflict</li>
            <li>413 — body exceeds 16 KB</li><li>415 — unsupported content type or encoding</li>
            <li>429 — request limit exceeded</li><li>503 — configuration or service unavailable</li>
          </ul>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>GET</Badge><code className="break-all">{base}/leads/&#123;lead_id&#125;</code></div>
          <p>Required scope <code>used_car:lead:read</code> (or <code>used_car:lead:write</code>). Send no body or query parameters. Returns the Final Review snapshot in 4 masked sections: <code>customer_and_vehicle</code>, <code>income_and_personal</code>, <code>selected_lender</code> and <code>documents</code>, plus <code>converted_to_loan</code>, <code>next_step</code> and <code>ready_for_submit</code>.</p>
          <Example label="200 Review summary (illustrative values)" value={{ success: true, requestId: '<request-reference>', lead_id: '<lead-public-uuid>', reference: 'UCLP-002', converted_to_loan: false, next_step: 'submit', ready_for_submit: true, customer_and_vehicle: { customer_name: 'Example Applicant', mobile_masked: '******0000', pan_masked: '******234F', case_type: 'used_car_purchase', email_masked: 'e***@example.com', address_saved: true, residence_type: 'Owned', pincode: '302018', vehicle_number: 'RJ14AB1234', maker_model: 'Example Maker Model', finance_status: 'Not Financed', vehicle_age: 4 }, income_and_personal: { completed: true, income_source: 'Salaried', company_name: 'Example Company', designation: 'Accountant', net_monthly_salary: 45000, total_work_exp: 5, marital_status: 'Single', has_mother_name: false }, selected_lender: { bank_id: 1, bank_name: 'Example Bank', logo_url: null, tentative_value: 500000, loan_amount_min: 400000, loan_amount_max: 450000, roi: 14, max_tenure_months: 60, emi_min: 9307, emi_max: 10471 }, documents: { required_documents: ['pan_card', 'aadhar_front', 'aadhar_back', 'rc_front', 'rc_back'], missing_documents: [], has_pending_scans: false, ready_for_submit: true, documents: [] } }} />
          <p>Handle 400 <code>INVALID_LEAD_ID</code> or <code>INVALID_LEAD_QUERY</code>, 403 <code>PARTNER_ACCESS_UNAVAILABLE</code>, 404 <code>LEAD_NOT_FOUND</code>, and 429 <code>RATE_LIMITED</code>.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>POST</Badge><code className="break-all">{base}/leads/&#123;lead_id&#125;/cibil/verify-otp</code></div>
          <p>Required scope <code>used_car:bureau</code>. Use the lead ID returned by Create Lead and submit the customer's six-digit OTP as a string. New keys include this permission. For an older lead-write key, rotate it with OTP verification permission and update the website backend.</p>
          <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 text-xs">{'Authorization: Bearer <PARTNER_API_KEY>\nContent-Type: application/json'}</pre>
          <div className="grid gap-3 lg:grid-cols-2">
            <Example label="Request" value={{ otp: '123456' }} />
            <Example label="200 Verified" value={{ success: true, requestId: '<request-reference>', lead_id: '<lead-public-uuid>', otp_verified: true, consent_status: 'verified', already_verified: false, verified_at: '<ISO-8601 UTC timestamp>', consent_valid_until: '<ISO-8601 UTC expiry>' }} />
            <Example label="400 Incorrect OTP" value={{ success: false, code: 'INVALID_OTP', message: 'Invalid OTP.', requestId: '<request-reference>', remaining_attempts: 4 }} />
          </div>
          <p>OTP expires after 180 seconds and allows five verification attempts per challenge. New OTPs are generated by the backend, sent through the existing Add Lead SMS method and verified against a keyed challenge. Consent is saved for the same lead, mobile and PAN. A repeat after verification returns <code>already_verified: true</code> and retains the original consent expiry of 30 days.</p>
          <h3 className="font-semibold">Response codes</h3>
          <ul className="grid gap-1 sm:grid-cols-2 text-xs">
            <li>400 — invalid OTP or request</li><li>401 — invalid or missing API key</li>
            <li>403 — missing scope or unavailable partner access</li><li>404 — lead not found for this partner</li>
            <li>409 — OTP unavailable, verification in progress or customer details changed</li><li>410 — OTP or consent expired</li>
            <li>429 — maximum attempts or rate limit reached</li><li>503 — OTP verification unavailable</li>
          </ul>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>POST</Badge><code className="break-all">{base}/leads/&#123;lead_id&#125;/cibil/resend-otp</code></div>
          <p>Required scope <code>used_car:bureau</code>. Send an empty JSON object. The backend uses the lead's saved mobile. A resend has a 60-second cooldown and a fresh 180-second challenge. Verified consent returns <code>already_verified: true</code> without sending another SMS.</p>
          <Example label="200 OTP sent" value={{ success: true, requestId: '<request-reference>', lead_id: '<lead-public-uuid>', already_verified: false, otp_status: 'sent', otp_sent: true, otp_expires_at: '<ISO-8601 UTC expiry>' }} />
          <p>Handle 429 <code>OTP_RESEND_COOLDOWN</code> using the <code>Retry-After</code> header, 429 <code>OTP_RATE_LIMITED</code>, 409 for an in-progress request and 503 for delivery failure.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>POST</Badge><code className="break-all">{base}/leads/&#123;lead_id&#125;/cibil</code></div>
          <p>Required scope <code>used_car:bureau</code>. Send an empty JSON object after verifying this lead's bureau consent. The response provides the credit score and selectable customer email and address options. Subject-bound cached reports are reused when available.</p>
          <Example label="200 Bureau summary" value={{ success: true, requestId: '<request-reference>', lead_id: '<lead-public-uuid>', credit_score: 750, no_hit: false, bureau_status: 'fetched', email_options: [], address_options: [], from_cache: false, consent_valid_until: '<ISO-8601 UTC expiry>', fetched_at: '<ISO-8601 UTC timestamp>' }} />
          <p>Handle 403 <code>CONSENT_REQUIRED</code>, 410 <code>CONSENT_EXPIRED</code>, 409 <code>LEAD_DETAILS_CHANGED</code> or <code>BUREAU_FETCH_IN_PROGRESS</code>, 429 <code>BUREAU_QUOTA_EXCEEDED</code> and 503 <code>BUREAU_UNAVAILABLE</code>.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>PUT</Badge><code className="break-all">{base}/leads/&#123;lead_id&#125;/vehicle</code></div>
          <p>Required scope <code>used_car:vehicle</code>. Send an empty JSON object <code>&#123;&#125;</code> (extra keys return <code>400 INVALID_VEHICLE_INPUT</code>). RC and IDV are obtained for the registration number stored on the lead (reusing cache if already fetched via <code>POST /consent/vehicle</code>). Raw owner name, engine number and chassis number stay hidden; use <code>owner_name_masked</code>, server-computed <code>owner_name_match</code> and <code>is_taxi</code>.</p>
          <Example label="200 Vehicle summary" value={{ success: true, requestId: '<request-reference>', lead_id: '<lead-public-uuid>', vehicle_number: 'RJ14AB1234', maker_name: 'Example maker', maker_model: 'Example model', variant_name: 'Example variant', fuel_type: 'Petrol', registration_date: '2022-01-01', manufacturing_date: '2021-12', owner_count: 1, ownership_type: 'First Owner', owner_name_masked: 'E**** O****', owner_name_match: true, vehicle_category: 'LMV', vehicle_category_description: 'Motor Car(LMV)', vehicle_class: 'Motor Car', permit_type: null, is_taxi: false, vehicle_age: 4, idv_value: 450000, financed: false, financer: null, vehicle_status: 'fetched', from_cache: false, fetched_at: '<ISO-8601 UTC timestamp>' }} />
          <p><code>vehicle_status</code> is <code>fetched</code> or <code>rc_only</code>. Handle 400 <code>INVALID_VEHICLE_INPUT</code> or <code>VEHICLE_NUMBER_MISSING</code>, 404 <code>VEHICLE_NOT_FOUND</code>, 409 <code>VEHICLE_FETCH_IN_PROGRESS</code>, 429 <code>VEHICLE_QUOTA_EXCEEDED</code> and 503 <code>VEHICLE_LOOKUP_UNAVAILABLE</code>.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>PATCH</Badge><code className="break-all">{base}/leads/&#123;lead_id&#125;/applicant</code></div>
          <p>Required scope <code>used_car:lead:write</code>. Save the customer's communication details even if bureau lookup is unavailable. Choose <code>manual</code> or <code>bureau</code> independently for email and address. Bureau selections require the bureau scope, active consent, and a returned email or address option for this lead.</p>
          <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 text-xs">{'Authorization: Bearer <PARTNER_API_KEY>\nContent-Type: application/json'}</pre>
          <ul className="grid gap-1 sm:grid-cols-2 text-xs">
            <li>email and email_source — required</li><li>address and address_source — required</li>
            <li>residence_type — Owned or Rented, required</li><li>landmark and six-digit pincode — required for manual address, optional for bureau address</li>
          </ul>
          <div className="grid gap-3 lg:grid-cols-2">
            <Example label="Manual communication details" value={{ email: 'test@example.com', email_source: 'manual', address: 'Example Address, Jaipur', address_source: 'manual', landmark: 'Near Main Road', pincode: '302018', residence_type: 'Owned' }} />
            <Example label="200 Saved" value={{ success: true, requestId: '<request-reference>', lead_id: '<lead-public-uuid>', communication_saved: true, email_source: 'manual', address_source: 'manual' }} />
          </div>
          <p>For an existing bureau address selected by the customer, pass <code>address_source: "bureau"</code> and the exact option. When omitted, pincode is read from the address if available. The endpoint validates the lead and saves the communication details without requesting a bureau report.</p>
          <p>Handle 400 <code>INVALID_APPLICANT_INPUT</code> or <code>INVALID_BUREAU_SELECTION</code>, 403 for insufficient scope or consent, 409 <code>LEAD_NOT_EDITABLE</code> or <code>BUREAU_OPTIONS_UNAVAILABLE</code>, 410 <code>CONSENT_EXPIRED</code> and 429 <code>RATE_LIMITED</code>.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>GET</Badge><code className="break-all">{base}/leads/&#123;lead_id&#125;/offers</code></div>
          <p>Required scope <code>used_car:offers</code>. New keys include it, and existing lead-write keys can receive it by rotation. Use the authorization header and the lead reference. Send no body or query parameters.</p>
          <p>Save applicant details and fetch RC/IDV first. The server evaluates lender serviceability, saved income details, and available verified bureau data using the existing Add Lead BRE engine. The two highest-ranked matched offers are recommended. An offer is an eligibility estimate subject to lender verification.</p>
          <Example label="200 Bank offers (illustrative values)" value={{ success: true, requestId: '<request-reference>', lead_id: '<lead-public-uuid>', offer_set_id: '<offer-set-uuid>', bureau_status: 'fetched', preliminary_reasons: [], idv_value: 500000, generated_at: '<ISO-8601 UTC timestamp>', expires_at: '<ISO-8601 UTC timestamp>', matched_offers: [{ bank_id: 1, bank_name: 'Example Bank', logo_url: null, status: 'matched', is_serviceable: true, is_eligible: true, is_recommended: true, loan_amount_min: 400000, loan_amount_max: 400000, roi: 12, tenure_months: 48, emi_min: 10534, emi_max: 10534, ltv: 80, branch_name: 'Example Branch', distance_km: 12, decision_route: 'STP', selected_scheme: null, non_stp_triggers: [], reason_codes: [], deprioritize: false }], preliminary_offers: [], unmatched_offers: [] }} />
          <p><code>preliminary_offers</code> contains indicative results when bureau data, required policy inputs, or a conclusive BRE decision are unavailable. <code>unmatched_offers</code> contains location or policy rejections. Missing bureau data does not prevent a preliminary search. The response excludes raw bureau records and internal staff contact details. Refresh offers when saved application details change or the offer set expires.</p>
          <p>Handle 403 for insufficient scope or consent, 409 <code>APPLICANT_DETAILS_REQUIRED</code>, <code>VEHICLE_DETAILS_REQUIRED</code>, <code>OFFERS_IN_PROGRESS</code> or <code>LEAD_DETAILS_CHANGED</code>, 422 <code>CUSTOMER_LOCATION_UNAVAILABLE</code>, 429 for quotas and 503 for service failure.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>POST</Badge><code className="break-all">{base}/leads/&#123;lead_id&#125;/select-lender</code></div>
          <p>Required scopes <code>used_car:offers</code> and <code>used_car:lead:write</code>. Use the authorization header and <code>Content-Type: application/json</code>. Send the latest <code>offer_set_id</code> and the numeric <code>bank_id</code> from the chosen card. Matched, preliminary and unmatched cards can all be selected.</p>
          <Example label="Request" value={{ offer_set_id: '<offer-set-uuid>', bank_id: 1 }} />
          <p>A successful response returns <code>selection_saved: true</code>, <code>selected_at</code>, <code>replayed</code> and the saved card as <code>selected_offer</code>. Render the returned offer status and terms. Preliminary and unmatched offers have <code>is_eligible: false</code> and <code>requires_review: true</code>. Selection saves the choice on the lead for the application flow.</p>
          <p>Refresh offers on 409 <code>OFFER_SET_EXPIRED</code>, <code>OFFER_SET_STALE</code> or <code>LENDER_UNAVAILABLE</code>. Also handle 400 <code>INVALID_LENDER_SELECTION</code>, 403 <code>MISSING_PARTNER_SCOPE</code>, 404 <code>OFFER_NOT_FOUND</code>, 409 <code>LEAD_NOT_EDITABLE</code> and 429 <code>RATE_LIMITED</code>. Older offer sets generated before signing require a refresh.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>PATCH</Badge><code className="break-all">{base}/leads/&#123;lead_id&#125;/income-details</code></div>
          <p>Required scope <code>used_car:lead:write</code>. After selecting a lender, save the remaining employment or business details and personal details before KYC upload. Use <code>Content-Type: application/json</code>. Display the saved income source, salary, salary credit mode and self-employed profile details as read-only. The server uses the saved income profile to validate this request.</p>
          <ul className="grid gap-1 text-xs sm:grid-cols-2">
            <li>All profiles require <code>marital_status</code> (Single, Married, Divorced or Widow).</li>
            <li>Married applicants must supply <code>spouse_name</code>.</li>
            <li><code>mother_name</code> is optional. Omit the key when empty (do not send <code>""</code>), or send <code>null</code> to clear it.</li>
            <li>Salaried applicants require company, designation, salary slip availability (Yes or No), current job years and total work experience.</li>
            <li>Self Employed applicants with the Business profile require business name, type and vintage.</li>
            <li>Other Self Employed profiles require the personal fields only.</li>
          </ul>
          <p>Send employment and business years as whole numbers from 0 to 99. Total work experience must be at least the current job experience.</p>
          <div className="grid gap-3 lg:grid-cols-2">
            <Example label="Salaried request" value={{ marital_status: 'Single', company_name: 'Example Company', designation: 'Accountant', salary_slip_available: 'Yes', current_job_years: 2, total_work_exp: 5 }} />
            <Example label="Self Employed Business request" value={{ marital_status: 'Married', spouse_name: 'Example Spouse', business_name: 'Example Traders', business_type: 'Retail', business_vintage: 5 }} />
          </div>
          <Example label="200 Saved" value={{ success: true, requestId: '<request-reference>', lead_id: '<lead-public-uuid>', income_details_saved: true, replayed: false, next_step: 'kyc_upload' }} />
          <p>Handle 400 <code>INVALID_INCOME_DETAILS</code>, 403 for missing scope or application consent, 404 <code>LEAD_NOT_FOUND</code>, 409 <code>LENDER_SELECTION_REQUIRED</code>, <code>INCOME_PROFILE_REQUIRED</code> or <code>LEAD_NOT_EDITABLE</code>, and 429 <code>RATE_LIMITED</code>. Upload the salary slip with the documents for the lead.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>GET</Badge><code className="break-all">{base}/leads/&#123;lead_id&#125;/documents</code></div>
          <p>Required scope <code>used_car:document:read</code> (or <code>used_car:document:write</code>). Send no body or query parameters. Poll this endpoint after upload to confirm malware/PDF scanning has completed and <code>ready_for_submit: true</code> before calling <code>POST /submit</code>.</p>
          <Example label="200 Document checklist" value={{ success: true, requestId: '<request-reference>', lead_id: '<lead-public-uuid>', required_documents: ['pan_card', 'aadhar_front', 'aadhar_back', 'rc_front', 'rc_back'], missing_documents: [], has_pending_scans: false, ready_for_submit: true, documents: [{ document_id: '<document-uuid>', document_type: 'pan_card', extension: '.png', file_size: 232319, status: 'ready_for_review', review_status: 'pending', updated_at: '<ISO-8601 UTC timestamp>' }] }} />
          <p>Handle 400 <code>INVALID_LEAD_ID</code> or <code>INVALID_DOCUMENTS_QUERY</code>, 403 for missing scope or consent, 404 <code>LEAD_NOT_FOUND</code>, and 429 <code>RATE_LIMITED</code>.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>POST</Badge><code className="break-all">{base}/leads/&#123;lead_id&#125;/documents</code></div>
          <p>Required scope <code>used_car:document:write</code>. Select a lender and save Income &amp; Personal Details first. Use the Bearer authorization header and an <code>Idempotency-Key</code> of 8–128 characters with each multipart request.</p>
          <p>Send one to six named file parts. The core slots are <code>pan_card</code>, <code>aadhar_front</code>, <code>aadhar_back</code>, <code>rc_front</code> and <code>rc_back</code>. Include <code>salary_slip</code> when the saved salaried application has salary slip availability set to Yes.</p>
          <p>Use PDF, JPG/JPEG or PNG. Limits are 10 MiB per file and 61 MiB for the multipart request. The HTTP client sets the multipart boundary. A single file can use the same endpoint for a replacement.</p>
          <Example label="202 Accepted (one file)" value={{ success: true, lead_id: '<lead-public-uuid>', requestId: '<request-reference>', batch_id: '<batch-uuid>', replayed: false, required_documents: ['pan_card', 'aadhar_front', 'aadhar_back', 'rc_front', 'rc_back', 'salary_slip'], documents: [{ document_id: '<document-uuid>', document_type: 'salary_slip', file_size: 120000, status: 'scan_pending' }] }} />
          <p>Replaying the same key with the same files returns <code>200</code> with the saved batch and current document statuses. A document is available for CRM review after its status becomes <code>ready_for_review</code>. An existing document stays active while a replacement is being scanned.</p>
          <p>Handle 400 for invalid slots or multipart data, 403 for missing scope or consent, 404 for inaccessible leads, 409 for an incomplete prior step, a pending scan or key reuse with changed files, 413 for size limits, 415 for unsupported types, 422 for unreadable files, 429 for quotas and 503 for unavailable document processing.</p>
        </section>
        <section className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2"><Badge>POST</Badge><code className="break-all">{base}/leads/&#123;lead_id&#125;/submit</code></div>
          <p>Required scope <code>used_car:submit</code>. Converts the completed lead into a CRM loan application once applicant details, RC/IDV, selected lender, income details and all required scanned documents are ready. Send an empty JSON object <code>&#123;&#125;</code> and an <code>Idempotency-Key</code> header (8–128 characters).</p>
          <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 text-xs">{'Authorization: Bearer <PARTNER_API_KEY>\nContent-Type: application/json\nIdempotency-Key: <UNIQUE_REQUEST_ID>'}</pre>
          <div className="grid gap-3 lg:grid-cols-2">
            <Example label="201 Submitted" value={{ success: true, requestId: '<request-reference>', lead_id: '<lead-public-uuid>', loan_id: '<loan-public-uuid>', loan_number: 'FN-2026-0001', status: 'submitted', replayed: false, submitted_at: '<ISO-8601 UTC timestamp>' }} />
            <Example label="409 Documents not ready" value={{ success: false, code: 'DOCUMENTS_NOT_READY', message: 'All required documents must finish scanning and be ready before submitting.', requestId: '<request-reference>', required_documents: ['pan_card', 'aadhar_front', 'aadhar_back', 'rc_front', 'rc_back'], missing_documents: ['rc_back'], has_pending_scans: true }} />
          </div>
          <p>Replaying the same <code>Idempotency-Key</code> returns HTTP 200 with <code>replayed: true</code>. Handle 400 <code>INVALID_SUBMIT_INPUT</code> or <code>INVALID_IDEMPOTENCY_KEY</code>, 403 for missing scope or consent, 404 <code>LEAD_NOT_FOUND</code>, 409 <code>DOCUMENTS_NOT_READY</code>, <code>LEAD_ALREADY_SUBMITTED</code>, <code>LEAD_NOT_EDITABLE</code>, <code>IDEMPOTENCY_CONFLICT</code> or incomplete prior steps, and 429 <code>RATE_LIMITED</code>.</p>
        </section>
      </CardContent>
    </Card>
  );
}
