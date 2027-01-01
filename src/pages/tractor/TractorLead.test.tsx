// @vitest-environment jsdom
// The whole Tractor Loan journey on screen, from the first question to Submit, with the server calls stubbed.
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apiMock = vi.hoisted(() => ({
  verifyPan: vi.fn(), readPanCard: vi.fn(), lookupRc: vi.fn(), readRcPhotos: vi.fn(), fetchReport: vi.fn(), fetchValuation: vi.fn(), searchLenders: vi.fn(),
  placeOfPincode: vi.fn(), saveDraft: vi.fn(), loadLead: vi.fn(), loadLoan: vi.fn(), savedDocumentTypes: vi.fn(), createLoan: vi.fn(), uploadDocument: vi.fn(), assignableUsers: vi.fn(),
}));
vi.mock('@/lib/tractor/api', async (original) => ({ ...await original<typeof import('@/lib/tractor/api')>(), ...apiMock }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 7, role: 'executive', name: 'Test Associate', phone: '9000000000' } }) }));
vi.mock('@/hooks/use-mobile', () => ({ useIsDesktop: () => false }));
const consent = vi.hoisted(() => ({ props: null as null | Record<string, unknown> }));
vi.mock('@/components/ConsentModal', () => ({ default: (props: Record<string, unknown>) => { if (props.isOpen) consent.props = props; return null; } }));
vi.mock('@/components/PartnerCreditReport', () => ({ default: () => null }));
vi.mock('@/components/PartnerLenderCard', () => ({ LenderLogo: () => null, useLenderColor: () => '#01BED9' }));
vi.mock('@/components/PartnerLeadPages', async () => {
  const { createContext } = await import('react');
  return {
    PartnerSaveDraftContext: createContext(null),
    PartnerPageHeader: () => null,
    PartnerCardHeading: () => null,
    PartnerFooter: () => null,
    LeadSubmittedReceipt: ({ reference, lender }: { reference?: string; lender: string }) => <div role="status">Submitted {reference} · {lender}</div>,
  };
});

import TractorLead from './TractorLead';

const type = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const choose = (name: RegExp) => fireEvent.click(screen.getByRole('radio', { name }));
const next = async (label: RegExp) => { fireEvent.click(await screen.findByRole('button', { name: label })); };
const file = (name: string) => new File(['x'], name, { type: 'image/jpeg' });
const upload = (label: string) => fireEvent.change(screen.getByLabelText(label), { target: { files: [file(`${label}.jpg`)] } });

function renderFlow() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/add-lead?car=tractor']}><TractorLead /></MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  consent.props = null;
  sessionStorage.clear();
  window.scrollTo = vi.fn();
  HTMLElement.prototype.scrollIntoView = vi.fn();
  apiMock.verifyPan.mockResolvedValue({ name: 'RAM SINGH', dob: '10-05-1980' });
  apiMock.fetchReport.mockImplementation(async (who: { pan: string; mobile: string }) => ({ key: `${who.pan}|${who.mobile}`, status: 'nohit', score: 0, accounts: [], full: {}, fetchedAt: new Date().toISOString() }));
  apiMock.placeOfPincode.mockResolvedValue({ city: 'Jaipur', state: 'Rajasthan' });
  apiMock.saveDraft.mockResolvedValue({ id: 55, public_id: 'LD55' });
  apiMock.searchLenders.mockResolvedValue([]);
  apiMock.assignableUsers.mockResolvedValue([]);
  apiMock.createLoan.mockResolvedValue({ id: 901, public_id: 'LN901', loan_number: 'TRLN-0001' });
  apiMock.uploadDocument.mockResolvedValue({});
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Tractor Loan flow on screen', () => {
  it('takes a first-time farmer buying a new tractor from the first question to a submitted application', async () => {
    renderFlow();

    // Screen 1: loan, customer, work (three questions), guarantor.
    choose(/^New tractor$/);
    expect(screen.queryByLabelText('Tractor number *')).toBeNull(); // a new tractor has no RC
    type('Customer mobile *', '9876543210');
    type('PAN number *', 'abcpe1234f');
    expect(await screen.findByText(/RAM SINGH/)).toBeTruthy();
    choose(/Own house/);
    choose(/No, first tractor/);
    type('Main work *', 'FARMER');
    expect(screen.getByRole('radio', { name: /Farm work/ }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(/First-time buyer — Farmer — Farm work/)).toBeTruthy();
    choose(/^No$/);
    fireEvent.click(screen.getByLabelText(/I confirm that all the information/));
    await next(/^Continue/);
    expect(apiMock.fetchReport).toHaveBeenCalledWith(expect.objectContaining({ pan: 'ABCPE1234F', mobile: '9876543210' }), false);

    // Screen 2: address and the new tractor.
    expect(await screen.findByText('Customer’s address')).toBeTruthy();
    type(/Current address/, 'Village Khera, Tehsil Kotputli');
    type('Pincode', '303108');
    await waitFor(() => expect((screen.getByLabelText('District / city') as HTMLInputElement).value).toBe('Jaipur'));
    type('Years at this address', '20');
    type('Make', 'Mahindra');
    type('Model', '575 DI');
    type('Tractor HP', '45');
    await next(/Next: Work and land/);

    // Screen 3: land, farm income, instalment plan, money.
    expect(await screen.findByText('Land and farm income')).toBeTruthy();
    choose(/Own land/);
    type('Land (acres)', '4');
    type('Yearly income from farm work', '360000');
    expect(screen.getByRole('radio', { name: /Half-yearly \(suits this income\)/ }).getAttribute('aria-checked')).toBe('true');
    type('Main bank', 'State Bank of India');
    within(screen.getByRole('radiogroup', { name: /Income tax return/ })).getByRole('radio', { name: 'No' }).click();
    type('Price on the dealer quotation', '800000');
    type('Margin money (own payment)', '160000');
    expect(screen.getByText('₹6,40,000')).toBeTruthy();
    await next(/Next: Credit report/);

    // Screen 4: credit report (no history here), then Screen 5: no lender set up yet.
    expect((await screen.findAllByText(/no credit history/)).length).toBeGreaterThan(0);
    await next(/Find lenders/);
    expect(await screen.findByText('No lender set up for Tractor Loan here')).toBeTruthy();
    await next(/Next: Documents/);
    expect(screen.getAllByText(/Tick "Send to Loan Operations"/).length).toBeGreaterThan(0); // cannot go on without a choice
    fireEvent.click(screen.getByRole('checkbox'));
    await next(/Next: Documents/);

    // Screen 6: required papers for a new tractor.
    expect(await screen.findByText(/required files added/)).toBeTruthy();
    expect(screen.queryByLabelText('Tractor RC front')).toBeNull();
    for (const d of ['Customer PAN card', 'Customer Aadhaar front', 'Customer Aadhaar back', 'Tractor Dealer quotation']) upload(d);
    await next(/Next: Check/);

    // Screen 7: review, then submit.
    expect(await screen.findByText('New tractor purchase')).toBeTruthy();
    expect(screen.getAllByText('Loan Operations choose').length).toBeGreaterThan(0);
    await next(/Submit application/);
    expect(await screen.findByText(/Submitted TRLN-0001/)).toBeTruthy();

    const body = apiMock.createLoan.mock.calls[0][0];
    expect(body.case_type).toBe('Tractor-New Purchase');
    expect(body.loan_amount).toBe(640000);
    expect(body.financier_name).toBeNull();
    const t = body.stage_data.tractor;
    expect(t).toMatchObject({
      case_type: 'tractor_new', lender_pending: true,
      profile: { ownership: 'FIRST_TIME', customer_profile: 'FARMER', usage: 'AGRICULTURAL', classification: 'FTB' },
      land: { ownership: 'OWNED', acres: 4 }, repayment: { frequency: 'HALF_YEARLY', instalments_per_year: 2 },
      tractor: { make: 'Mahindra', model: '575 DI', hp: 45, value: 800000, value_source: 'quotation' },
      purchase: { deal_amount: 800000, margin_amount: 160000, required_loan: 640000, required_ltv: 80 },
      guarantor: null,
    });
    expect(apiMock.uploadDocument.mock.calls.map(c => c[1]).sort()).toEqual(['aadhar_back', 'aadhar_front', 'dealer_quotation', 'pan_card']);
    // Kept for the backend check in App-backend-main (tractorSubmissionProblems must accept it).
    if (process.env.TRACTOR_FLOW_OUT) (await import('node:fs')).writeFileSync(process.env.TRACTOR_FLOW_OUT, JSON.stringify(body));
  }, 30_000);

  it('a balance transfer asks for the tractor number, looks up the RC and links the running loan', async () => {
    apiMock.lookupRc.mockResolvedValue({ key: 'RJ14RC1234', data: { maker_description: 'SWARAJ', maker_model: '744 FE', owner_name: 'RAM SINGH', vehicle_class: 'Tractor (Agricultural)', rc_status: 'ACTIVE', financer: 'MAHINDRA AND MAHINDRA FINANCIAL SERVICES' }, vehicleAge: '4 years', financeStatus: 'Financed' });
    apiMock.fetchReport.mockImplementation(async (who: { pan: string; mobile: string }) => ({ key: `${who.pan}|${who.mobile}`, status: 'done', score: 742, full: {}, fetchedAt: new Date().toISOString(),
      accounts: [{ account_number: 'TL-77', account_type: 'Tractor Loan', subscriber_name: 'Mahindra Finance', account_status: 'Active', current_balance: 280000, payment_history: [{ month: 12, year: 2026, days_past_due: 0 }] }] }));
    renderFlow();
    choose(/^BT\/Top-up$/);
    choose(/No, only transfer/);
    type('Tractor number *', 'rj14rc1234');
    await waitFor(() => expect(apiMock.lookupRc).toHaveBeenCalledWith('RJ14RC1234', ''), { timeout: 3000 });
    expect(await screen.findByText(/Tractor, agricultural registration, RC active/)).toBeTruthy();
    type('Customer mobile *', '9876543210');
    type('PAN number *', 'ABCPE1234F');
    expect(await screen.findByText(/RAM SINGH/)).toBeTruthy();
    choose(/Own house/);
    // Refinance: ownership is not asked (a current owner), the work is.
    expect(screen.queryByText(/Tractor before this one/)).toBeNull();
    type('Main work *', 'COMMERCIAL_OPERATOR');
    choose(/^Yes$/);
    expect(screen.getByLabelText('Relationship *')).toBeTruthy();
    choose(/^No$/);
    fireEvent.click(screen.getByLabelText(/I confirm that all the information/));
    await next(/^Continue/);
    // The likeliest running loan is picked for the user.
    expect(await screen.findByRole('radio', { name: /Mahindra Finance/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Mahindra Finance/ }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Same lender as the RC')).toBeTruthy();
  }, 20_000);
  it('a guarantor gives their own OTP for their credit report, and the agent can go on without it', async () => {
    apiMock.fetchReport.mockImplementation(async (who: { pan: string; mobile: string }) => (who.pan === 'ABCPK1234F' ? 'consent' : { key: `${who.pan}|${who.mobile}`, status: 'nohit', score: 0, accounts: [], full: {}, fetchedAt: new Date().toISOString() }));
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ otpVerificationId: 'otp-1' }), { status: 200 }));
    renderFlow();
    choose(/^New tractor$/);
    type('Customer mobile *', '9876543210');
    type('PAN number *', 'ABCPE1234F');
    expect(await screen.findByText(/RAM SINGH/)).toBeTruthy();
    choose(/Own house/);
    choose(/No, first tractor/);
    type('Main work *', 'FARMER');
    choose(/^Yes$/);
    type('Guarantor mobile *', '9123456789');
    type('Guarantor PAN *', 'ABCPK1234F');
    await waitFor(() => expect(apiMock.verifyPan).toHaveBeenCalledWith('ABCPK1234F'));
    type('Relationship *', 'Father');
    within(screen.getByRole('radiogroup', { name: 'Guarantor house *' })).getByRole('radio', { name: 'Own house' }).click();
    fireEvent.click(screen.getByLabelText(/I confirm that all the information/));
    await next(/^Continue/);
    // The customer's report first (no consent popup here: the mock answers at once), then the guarantor's on their own OTP.
    expect(await screen.findByRole('dialog', { name: 'Guarantor consent' })).toBeTruthy();
    expect(apiMock.fetchReport).toHaveBeenCalledWith(expect.objectContaining({ pan: 'ABCPK1234F', mobile: '9123456789' }), false);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/consent\/otp\/trigger$/);
    expect(JSON.parse(String(init.body))).toMatchObject({ mobileNumber: '9123456789', purposeIds: ['BUREAU_PULL'], fallbackReason: 'AGENT_OVERRIDE' });
    expect(consent.props).toBeNull(); // no customer link for the guarantor
    fireEvent.click(screen.getByRole('button', { name: /Go on without the guarantor/ }));
    expect(await screen.findByText('Customer’s address')).toBeTruthy();
    fetchSpy.mockRestore();
  }, 20_000);
  it('step 1 is the Used Car step 1: mobile, PAN and plan first, and it does not go on without the confirm tick', async () => {
    renderFlow();
    const labels = ['Customer mobile *', 'PAN number *'].map(l => screen.getByLabelText(l));
    expect(labels[0].compareDocumentPosition(labels[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: 'Loan plan *' })).toBeTruthy();
    choose(/^New tractor$/);
    type('Customer mobile *', '9876543210');
    type('PAN number *', 'ABCPE1234F');
    expect(await screen.findByText(/RAM SINGH/)).toBeTruthy();
    choose(/Own house/);
    choose(/No, first tractor/);
    type('Main work *', 'FARMER');
    choose(/^No$/);
    await next(/^Continue/);
    expect(await screen.findAllByText('Tick the box to confirm the details')).toBeTruthy();
    expect(apiMock.fetchReport).not.toHaveBeenCalled();
  }, 20_000);
});
