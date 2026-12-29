'use strict';
const crypto = require('node:crypto');
const { MAX_MOMENTS, WEEK_MS, isExpired, approve, oldestFirst } = require('./moments-policy');

// Storage service for the existing Express routes. Uses the existing Upstash REST command adapter.
// The supplied `command` function must throw on Redis errors (rather than returning null).
function createMomentsStore({ command, now = Date.now, prefix = 'sb:moment:v2:' }) {
  if (typeof command !== 'function') throw new TypeError('command is required');
  const indexKey = prefix + 'index';
  const photoKey = id => prefix + 'photo:' + id;
  let pending = Promise.resolve();
  function exclusive(fn) {
    const next = pending.then(fn, fn);
    pending = next.catch(() => {});
    return next;
  }
  async function readIndex() {
    const raw = await command(['GET', indexKey]);
    if (!raw) return [];
    const ids = JSON.parse(raw);
    if (!Array.isArray(ids)) throw new Error('Invalid Moments index');
    return [...new Set(ids.filter(id => typeof id === 'string' && /^[a-zA-Z0-9-]{8,80}$/.test(id)))];
  }
  async function writeIndex(ids) { await command(['SET', indexKey, JSON.stringify(ids)]); }
  async function read(id) {
    if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(id)) return null;
    const raw = await command(['GET', photoKey(id)]);
    return raw ? JSON.parse(raw) : null;
  }
  async function prune() {
    const ids = await readIndex(), retained = [], records = [];
    for (const id of ids) {
      const item = await read(id);
      if (!item) continue;
      if (isExpired(item, now())) { await command(['DEL', photoKey(id)]); continue; }
      retained.push(id); records.push(item);
    }
    if (retained.length !== ids.length) await writeIndex(retained);
    return records;
  }
  async function submit({ data, caption = '', shoutout = '', consent }) {
    return exclusive(async () => {
      if (consent !== true || typeof data !== 'string' || !/^[A-Za-z0-9+/=]{100,95000}$/.test(data)) throw new Error('Invalid photo or consent');
      const records = await prune();
      if (records.length >= MAX_MOMENTS) throw new Error('Moments wall is full (100 photos).');
      const id = `${now()}-${crypto.randomBytes(8).toString('hex')}`;
      const item = { id, data, caption: String(caption).slice(0,100), shoutout: String(shoutout).slice(0,140), ok:false, submittedAt:now(), approvedAt:null };
      await command(['SET', photoKey(id), JSON.stringify(item)]); // Pending images do not expire before review.
      try { await writeIndex([...records.map(x => x.id), id]); }
      catch (e) { await command(['DEL', photoKey(id)]); throw e; }
      return { id, ok:true };
    });
  }
  async function approveId(id) {
    return exclusive(async () => {
      const item = await read(id);
      if (!item || isExpired(item, now())) return null;
      if (item.ok) return item;
      const updated = approve(item, now());
      const seconds = Math.max(1, Math.ceil((updated.approvedAt + WEEK_MS - now()) / 1000));
      await command(['SET', photoKey(id), JSON.stringify(updated), 'EX', seconds]);
      return updated;
    });
  }
  async function deleteId(id) {
    return exclusive(async () => {
      const ids = await readIndex();
      if (!ids.includes(id)) return false;
      await command(['DEL', photoKey(id)]);
      await writeIndex(ids.filter(x => x !== id));
      return true;
    });
  }
  async function list({ publicOnly = false } = {}) {
    const items = await exclusive(prune);
    const visible = publicOnly ? items.filter(x => x.ok) : items;
    return oldestFirst(visible).map(x => publicOnly ? ({ id:x.id, caption:x.caption, shoutout:x.shoutout, approvedAt:x.approvedAt }) : x);
  }
  return { submit, approveId, deleteId, list, read, prune };
}
module.exports = { createMomentsStore };
