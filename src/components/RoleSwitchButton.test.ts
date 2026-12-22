import { describe, expect, it } from 'vitest';
import { isSafeRoleSwitchUrl, switchTargetRoles } from './RoleSwitchButton';

describe('dual role switch', () => {
  it('offers every other role the server lists', () => {
    const all = ['team_leader', 'loan_operations', 'operation_team', 'accountant'];
    expect(switchTargetRoles({ role: 'team_leader', available_roles: all })).toEqual(['loan_operations', 'operation_team', 'accountant']);
    expect(switchTargetRoles({ role: 'accountant', available_roles: all })).toEqual(['team_leader', 'loan_operations', 'operation_team']);
    expect(switchTargetRoles({ role: 'team_leader', available_roles: ['team_leader'] })).toEqual([]);
    expect(switchTargetRoles({ role: 'team_leader' })).toEqual([]);
    expect(switchTargetRoles(null)).toEqual([]);
  });

  it('follows only a Finonest (or local) /sso hand-off with a ticket', () => {
    expect(isSafeRoleSwitchUrl('https://ops.finonest.com/sso?ticket=sso_abc')).toBe(true);
    expect(isSafeRoleSwitchUrl('https://app.finonest.com/sso?ticket=sso_abc')).toBe(true);
    expect(isSafeRoleSwitchUrl('http://ops.localhost:3001/sso?ticket=sso_abc')).toBe(true);
    expect(isSafeRoleSwitchUrl('https://evil.example.com/sso?ticket=sso_abc')).toBe(false);
    expect(isSafeRoleSwitchUrl('https://finonest.com.evil.io/sso?ticket=sso_abc')).toBe(false);
    expect(isSafeRoleSwitchUrl('http://ops.finonest.com/sso?ticket=sso_abc')).toBe(false);
    expect(isSafeRoleSwitchUrl('https://ops.finonest.com/login?ticket=sso_abc')).toBe(false);
    expect(isSafeRoleSwitchUrl('https://ops.finonest.com/sso?ticket=abc')).toBe(false);
    expect(isSafeRoleSwitchUrl('javascript:alert(1)')).toBe(false);
  });
});
