import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALLOWED_BANK_LOAN_SUBCATEGORIES,
  isExcludedRetailLoanSubcategory,
  filterEditableBankSubcategories,
  normalizeBranchSubcategoryLabel,
  collectBankFilterSubcategories,
  buildAllowedProductSubcategoryOptions,
} from './bankSubcategories';

describe('LC-02 bank and branch subcategory filtering', () => {
  it('exposes only New Car Loan and Used Car Loan checkboxes for banks', () => {
    expect([...ALLOWED_BANK_LOAN_SUBCATEGORIES]).toEqual(['New Car Loan', 'Used Car Loan']);
  });

  it('excludes non-vehicle retail loan tags while preserving car and vehicle categories', () => {
    for (const excluded of [
      'Gold Loan',
      'Business Loan',
      'Home Loan',
      'Loan Against Property',
      'LAP',
      'Personal Loan',
      'Two Wheeler',
      'Credit Card',
      'cc',
    ]) {
      expect(isExcludedRetailLoanSubcategory(excluded)).toBe(true);
    }

    for (const allowed of [
      'New Car Loan',
      'Used Car Loan',
      'Used Car - Purchase',
      'Used Car Refinance',
      'Used Car BT/Top-Up',
      'Commercial Vehicle',
      'Tractor',
      'Construction Eqp.',
    ]) {
      expect(isExcludedRetailLoanSubcategory(allowed)).toBe(false);
    }
  });

  it('safely strips legacy excluded subcategories when loading an existing bank for edit', () => {
    expect(
      filterEditableBankSubcategories(['Used Car Loan', 'Personal Loan', 'Home Loan', 'New Car Loan'])
    ).toEqual(['Used Car Loan', 'New Car Loan']);
    expect(filterEditableBankSubcategories(['Business Loan', 'Gold Loan'])).toEqual([]);
    expect(filterEditableBankSubcategories(null)).toEqual([]);
  });

  it('normalizes branch strings and suppresses excluded retail tags in filter options', () => {
    expect(normalizeBranchSubcategoryLabel('Used Car - Purchase')).toBe('Used Car Loan');
    expect(normalizeBranchSubcategoryLabel('UCL')).toBe('Used Car Loan');
    expect(normalizeBranchSubcategoryLabel('New Car Purchase')).toBe('New Car Loan');
    expect(normalizeBranchSubcategoryLabel('Commercial Vehicle')).toBe('Commercial Vehicle');
    expect(normalizeBranchSubcategoryLabel('Personal Loan')).toBeNull();
    expect(normalizeBranchSubcategoryLabel('Business Loan')).toBeNull();

    const filters = collectBankFilterSubcategories({
      bankSubcategory: ['Used Car Loan', 'Personal Loan', 'Business Loan'],
      selectedCategory: 'Loan',
      branches: [
        { product: 'Personal Loan, Used Car - Purchase, Commercial Vehicle', new_car_purchase: true },
        { product: 'Credit Card, Home Loan, Gold Loan' },
      ],
    });

    expect(filters).toEqual(['Used Car Loan', 'New Car Loan', 'Commercial Vehicle']);
  });

  it('keeps BankFormModal, BankManagement, and BranchFormTable wired to shared helper', () => {
    const modalSrc = fs.readFileSync(path.resolve(__dirname, '../components/BankFormModal.tsx'), 'utf8');
    const bankMgmtSrc = fs.readFileSync(path.resolve(__dirname, '../pages/BankManagement.tsx'), 'utf8');
    const branchTableSrc = fs.readFileSync(path.resolve(__dirname, '../components/BranchFormTable.tsx'), 'utf8');

    expect(modalSrc).toContain('ALLOWED_BANK_LOAN_SUBCATEGORIES');
    expect(modalSrc).toContain('filterEditableBankSubcategories');
    expect(modalSrc).not.toContain("'Gold Loan'");
    expect(modalSrc).not.toContain("'Loan Against Property'");
    expect(bankMgmtSrc).toContain('collectBankFilterSubcategories');
    expect(branchTableSrc).toContain('collectBankFilterSubcategories');
  });

  it('LC-03 builds Product Management subcategories strictly from car/vehicle tags and keeps filter options car-only', () => {
    const options = buildAllowedProductSubcategoryOptions([
      'Personal Loan',
      'Business Loan',
      'ucl',
      'New Car Loan',
      'Home Loan',
      'Commercial Vehicle',
      'Credit Card',
    ]);
    expect(options).toEqual([
      { value: 'Used Car Loan', label: 'Used Car Loan' },
      { value: 'New Car Loan', label: 'New Car Loan' },
      { value: 'Commercial Vehicle', label: 'Commercial Vehicle' },
    ]);

    const prodMgmtSrc = fs.readFileSync(path.resolve(__dirname, '../pages/ProductManagement.tsx'), 'utf8');
    expect(prodMgmtSrc).toContain('buildAllowedProductSubcategoryOptions');
    expect(prodMgmtSrc).toContain('<option value="used_car_loan">Used Car Loan</option>');
    expect(prodMgmtSrc).not.toContain('value="personal_loan"');
    expect(prodMgmtSrc).not.toContain('value="business_loan"');
  });
});
