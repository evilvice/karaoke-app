'use strict';
// Pure policy helpers. Does not mutate Redis or existing karaoke routes.
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_MOMENTS = 100;
function approvalTimestamp(moment) {
  const n = Number(moment && moment.approvedAt);
  return Number.isFinite(n) && n > 0 ? n : null;
}
function isExpired(moment, now = Date.now()) {
  const approved = approvalTimestamp(moment);
  return approved !== null && now >= approved + WEEK_MS;
}
function approve(moment, now = Date.now()) {
  if (!moment || typeof moment !== 'object') throw new TypeError('Invalid moment');
  return { ...moment, ok: true, approvedAt: approvalTimestamp(moment) || now };
}
function canAccept(total) { return Number.isInteger(total) && total >= 0 && total < MAX_MOMENTS; }
function oldestFirst(items) {
  return [...items].sort((a,b) => (approvalTimestamp(a) || Number(a.id) || 0) - (approvalTimestamp(b) || Number(b.id) || 0));
}
module.exports = { WEEK_MS, MAX_MOMENTS, approvalTimestamp, isExpired, approve, canAccept, oldestFirst };
