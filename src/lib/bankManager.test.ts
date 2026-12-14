import { describe, expect, it } from 'vitest';
import { BranchOption, initialChoice, keepOrChoose, listManagers } from './bankManager';

const b = (id: number, key: string, name: string | null, onApplication = false) =>
  ({ id, branch_name: `B${id}`, manager_key: key, sales_manager_name: name, on_application: onApplication }) as BranchOption;

describe('bank manager choice', () => {
  it('lists a manager who has several branches once', () => {
    const managers = listManagers([b(1, '98', null), b(2, '98', 'Ravi'), b(3, '77', 'Asha'), b(4, '', null)]);
    expect(managers).toEqual([
      { key: '98', label: 'Ravi', count: 2 },
      { key: '77', label: 'Asha', count: 1 },
      { key: '', label: 'Manager not added', count: 1 },
    ]);
  });

  it('selects the only branch by itself', () => {
    expect(initialChoice([b(1, '98', 'Ravi')])).toEqual({ managerKey: '98', branchId: 1 });
  });

  it('starts on the branch already written on the application', () => {
    expect(initialChoice([b(1, '98', 'Ravi'), b(2, '77', 'Asha', true)])).toEqual({ managerKey: '77', branchId: 2 });
  });

  it('asks the person to choose when there are several', () => {
    expect(initialChoice([b(1, '98', 'Ravi'), b(2, '77', 'Asha')])).toEqual({ managerKey: null, branchId: null });
    expect(initialChoice([b(1, '98', 'Ravi'), b(2, '98', 'Ravi')])).toEqual({ managerKey: '98', branchId: null });
  });

  it('keeps the branch the person picked when the list is read again', () => {
    const list = [b(1, '98', 'Ravi', true), b(2, '77', 'Asha')];
    expect(keepOrChoose(list, 2)).toEqual({ managerKey: '77', branchId: 2 });
    expect(keepOrChoose(list, 9)).toEqual({ managerKey: '98', branchId: 1 });
    expect(keepOrChoose(list, null)).toEqual({ managerKey: '98', branchId: 1 });
  });
});
