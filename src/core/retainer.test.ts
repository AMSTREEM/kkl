import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgencyClient } from '../types/os';
import { buildScopeNote, buildStatement, getRetainerStatus, logRetainerHours, recordApproval } from './retainer';

const base = { id: 'c1', ownerId: 'u', name: 'Ada', company: 'Acme', serviceType: 'Retainer', stage: 'active', monthlyValue: 1000, nextAction: '', nextActionDate: '' } as AgencyClient;

test('levels move from untracked to ok, near and over', () => {
  assert.equal(getRetainerStatus(base, '2027-01').level, 'untracked');
  let c: AgencyClient = { ...base, hoursIncluded: 10 };
  c = logRetainerHours(c, 5, 'Homepage', '2027-01-04');
  assert.equal(getRetainerStatus(c, '2027-01').level, 'ok');
  c = logRetainerHours(c, 3, '', '2027-01-05');
  assert.equal(getRetainerStatus(c, '2027-01').level, 'near');
  c = logRetainerHours(c, 3.5, '', '2027-01-06');
  assert.deepEqual(getRetainerStatus(c, '2027-01'), { included: 10, used: 11.5, remaining: 0, over: 1.5, level: 'over' });
  assert.match(buildScopeNote(c, '2027-01'), /1\.5 h over the 10 h/);
});

test('a new month starts from zero and corrections never go below zero', () => {
  const c = logRetainerHours({ ...base, hoursIncluded: 10 }, 9, '', '2027-01-04');
  assert.equal(getRetainerStatus(c, '2027-02').used, 0);
  assert.equal(logRetainerHours(c, 2, '', '2027-02-01').hoursUsed, 2);
  assert.equal(logRetainerHours(c, -20, '', '2027-01-07').hoursUsed, 0);
});

test('the statement lists dated work and records approval of extra time once', () => {
  let c = logRetainerHours({ ...base, hoursIncluded: 2 }, 3, 'New pricing page', '2027-01-04');
  c = recordApproval(c, 'Agreed by email', '2027-01-05');
  assert.equal(recordApproval(c, '', '2027-01-06'), c);
  const text = buildStatement(c, '2027-01');
  assert.match(text, /2027-01-04 {2}3 h {2}New pricing page/);
  assert.match(text, /Approved 1 h extra: Agreed by email/);
  assert.match(text, /approval recorded for 1 h/);
});
