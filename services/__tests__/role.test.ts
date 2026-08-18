import { describe, it, expect } from 'vitest';
import { roleFromClerk, isViewAllowed } from '../role';
import { UserRole, View } from '../../types';

describe('roleFromClerk', () => {
  it('maps all four roles', () => {
    expect(roleFromClerk({ role: 'doctor' })).toBe(UserRole.Doctor);
    expect(roleFromClerk({ role: 'patient' })).toBe(UserRole.Patient);
    expect(roleFromClerk({ role: 'pharmacy' })).toBe(UserRole.Pharmacy);
    expect(roleFromClerk({ role: 'admin' })).toBe(UserRole.Admin);
  });

  it('falls back to patient on missing/unknown metadata (§5.2)', () => {
    expect(roleFromClerk(undefined)).toBe(UserRole.Patient);
    expect(roleFromClerk({})).toBe(UserRole.Patient);
    expect(roleFromClerk({ role: 'superuser' })).toBe(UserRole.Patient);
    expect(roleFromClerk(null)).toBe(UserRole.Patient);
  });
});

describe('isViewAllowed', () => {
  it('blocks cross-role views', () => {
    expect(isViewAllowed(UserRole.Patient, View.Dashboard)).toBe(false);
    expect(isViewAllowed(UserRole.Doctor, View.Dashboard)).toBe(true);
    expect(isViewAllowed(UserRole.Patient, View.PatientDashboard)).toBe(true);
    expect(isViewAllowed(UserRole.Pharmacy, View.Inventory)).toBe(true);
    expect(isViewAllowed(UserRole.Admin, View.Dashboard)).toBe(false);
    expect(isViewAllowed(UserRole.Admin, View.PatientDashboard)).toBe(false);
  });
});
