'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createUploadMaintenanceGuard} = require('../lib/moments-upload-maintenance');
function response() { return {code:200, status(n){this.code=n;return this;}, set(){return this;}, json(data){this.data=data;return this;}}; }
test('blocks upload when migration lock exists',async()=>{let calls=0;const res=response();await createUploadMaintenanceGuard(async()=> 'locked')({method:'POST',path:'/api/moments'},res,()=>calls++);assert.equal(res.code,503);assert.equal(calls,0);});
test('allows upload when unlocked',async()=>{let calls=0;await createUploadMaintenanceGuard(async()=>null)({method:'POST',path:'/api/moments'},response(),()=>calls++);assert.equal(calls,1);});
test('fails closed if Redis is unavailable',async()=>{let calls=0;const res=response();await createUploadMaintenanceGuard(async()=>{throw Error('offline');})({method:'POST',path:'/api/moments'},res,()=>calls++);assert.equal(res.code,503);assert.equal(calls,0);});
test('does not interfere with karaoke search',async()=>{let calls=0;await createUploadMaintenanceGuard(async()=>{throw Error('offline');})({method:'GET',path:'/api/search'},response(),()=>calls++);assert.equal(calls,1);});
