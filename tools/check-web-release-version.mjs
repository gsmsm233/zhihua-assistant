// Verify actual module logic with injected package/env, no live env or service.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const pkg=JSON.parse(readFileSync('package.json','utf8'));
const source=readFileSync('server/version.mjs','utf8').replace('import fs from "node:fs";','').replaceAll('import.meta.url','"file:///fixture/server/version.mjs"').replaceAll('export ','');
function evaluate(env){return vm.runInNewContext(source+';({APP_VERSION,MIN_CLIENT_VERSION,LATEST_CLIENT_VERSION,versionAtLeast,updatePayload});',{fs:{readFileSync:()=>JSON.stringify({version:pkg.version})},process:{env},URL});}
const defaults=evaluate({});assert.equal(defaults.APP_VERSION,pkg.version);assert.equal(defaults.MIN_CLIENT_VERSION,'0.4.3');assert.equal(defaults.LATEST_CLIENT_VERSION,'0.4.3');assert(defaults.versionAtLeast('0.4.3',defaults.MIN_CLIENT_VERSION));assert(defaults.versionAtLeast('0.4.5',defaults.MIN_CLIENT_VERSION));
const custom=evaluate({MIN_CLIENT_VERSION:'0.4.6',LATEST_CLIENT_VERSION:'0.4.7',CLIENT_UPDATE_URL:'https://example.invalid/new.apk'});assert.equal(custom.MIN_CLIENT_VERSION,'0.4.6');assert.equal(custom.LATEST_CLIENT_VERSION,'0.4.7');assert.equal(custom.updatePayload().updateUrl,'https://example.invalid/new.apk');
console.log(`PASS: Web/server ${pkg.version} does not implicitly force an unreleased APK; explicit operator minimum/latest overrides preserved.`);
