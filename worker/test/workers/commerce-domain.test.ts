/**
 * Stage G — Commerce domain unit tests (pure functions, no D1).
 * Parity COM-1 (pricing), COM-5/6 (orders, entitlements).
 */
import { describe, expect, it } from 'vitest';
import { decimalToMinor, formatMoney, isValidCurrency } from '../../src/domain/pricing';
import { isValidTransition, isRefundRequestEligible, entitlementStatusOnRefund, type OrderStatus } from '../../src/domain/orders';
import { isActive, hasAccess } from '../../src/domain/entitlements';

// ─── pricing ─────────────────────────────────────────────────────────────────

describe('decimalToMinor', () => {
  it('converts whole dollars', () => expect(decimalToMinor('10')).toBe(1000));
  it('converts two decimal places', () => expect(decimalToMinor('9.99')).toBe(999));
  it('converts one decimal place', () => expect(decimalToMinor('9.9')).toBe(990));
  it('converts zero', () => expect(decimalToMinor('0')).toBe(0));
  it('converts "0.00"', () => expect(decimalToMinor('0.00')).toBe(0));
  it('converts numeric input', () => expect(decimalToMinor(14.99)).toBe(1499));
  it('trims whitespace', () => expect(decimalToMinor(' 5.00 ')).toBe(500));
  it('throws on empty string', () => expect(() => decimalToMinor('')).toThrow(RangeError));
  it('throws on negative', () => expect(() => decimalToMinor('-1.00')).toThrow(RangeError));
  it('throws on three decimal places', () => expect(() => decimalToMinor('1.999')).toThrow(RangeError));
  it('throws on non-numeric', () => expect(() => decimalToMinor('abc')).toThrow(RangeError));
});

describe('formatMoney', () => {
  it('formats USD', () => expect(formatMoney(999, 'USD')).toBe('$9.99'));
  it('formats EUR', () => expect(formatMoney(1050, 'EUR')).toBe('€10.50'));
  it('formats GBP', () => expect(formatMoney(500, 'GBP')).toBe('£5.00'));
  it('formats unknown currency with code suffix', () => expect(formatMoney(2000, 'CAD')).toBe('20.00 CAD'));
  it('formats zero', () => expect(formatMoney(0, 'USD')).toBe('$0.00'));
});

describe('isValidCurrency', () => {
  it('accepts three uppercase letters', () => expect(isValidCurrency('USD')).toBe(true));
  it('rejects lowercase', () => expect(isValidCurrency('usd')).toBe(false));
  it('rejects two-letter code', () => expect(isValidCurrency('US')).toBe(false));
  it('rejects numbers', () => expect(isValidCurrency('123')).toBe(false));
  it('rejects non-string', () => expect(isValidCurrency(42)).toBe(false));
});

// ─── orders ──────────────────────────────────────────────────────────────────

describe('isValidTransition', () => {
  const cases: [OrderStatus, OrderStatus, boolean][] = [
    ['paid',         'refunded',     true],
    ['paid',         'disputed',     true],
    ['paid',         'charged_back', true],
    ['paid',         'review',       true],
    ['paid',         'declined',     false],
    ['paid',         'paid',         false],
    ['disputed',     'refunded',     true],
    ['disputed',     'charged_back', true],
    ['disputed',     'paid',         true],
    ['disputed',     'declined',     false],
    ['review',       'paid',         true],
    ['review',       'declined',     true],
    ['review',       'refunded',     true],
    ['refunded',     'paid',         false],
    ['charged_back', 'paid',         false],
    ['declined',     'paid',         true],  // C-7: reconciliation path allowed
  ];
  for (const [from, to, expected] of cases) {
    it(`${from} → ${to}: ${expected}`, () => expect(isValidTransition(from, to)).toBe(expected));
  }
});

describe('isRefundRequestEligible', () => {
  it('allows paid orders', () => expect(isRefundRequestEligible({ status: 'paid' })).toBe(true));
  it('denies refunded orders', () => expect(isRefundRequestEligible({ status: 'refunded' })).toBe(false));
  it('denies disputed orders', () => expect(isRefundRequestEligible({ status: 'disputed' })).toBe(false));
  it('denies declined orders', () => expect(isRefundRequestEligible({ status: 'declined' })).toBe(false));
  it('denies charged_back orders', () => expect(isRefundRequestEligible({ status: 'charged_back' })).toBe(false));
});

describe('entitlementStatusOnRefund', () => {
  it('always returns revoked', () => expect(entitlementStatusOnRefund()).toBe('revoked'));
});

// ─── entitlements ─────────────────────────────────────────────────────────────

describe('isActive', () => {
  it('active → true', () => expect(isActive({ status: 'active' })).toBe(true));
  it('suspended → false', () => expect(isActive({ status: 'suspended' })).toBe(false));
  it('revoked → false', () => expect(isActive({ status: 'revoked' })).toBe(false));
});

describe('hasAccess', () => {
  it('empty list → false', () => expect(hasAccess([])).toBe(false));
  it('all revoked → false', () => expect(hasAccess([{ status: 'revoked' }, { status: 'suspended' }])).toBe(false));
  it('one active → true', () => expect(hasAccess([{ status: 'revoked' }, { status: 'active' }])).toBe(true));
  it('all active → true', () => expect(hasAccess([{ status: 'active' }])).toBe(true));
});
