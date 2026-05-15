/**
 * datago-catalog-all.json 의 전체 분포 점검
 * 웹 UI 카운트(111,277)와 차이 원인 추적용
 */
import { readFileSync } from 'node:fs';

const all = JSON.parse(
  readFileSync('_workspace/datago-catalog-all.json', 'utf8'),
);

function bucket(rows, key) {
  const m = new Map();
  for (const r of rows) {
    const k = String(r[key] ?? '(unknown)');
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

console.log(`전체 다운로드: ${all.length.toLocaleString()}건`);
console.log(`웹 UI 카운트:  111,277건`);
console.log(`차이:          ${(111277 - all.length).toLocaleString()}건\n`);

console.log('=== list_type 전체 분포 ===');
console.table(bucket(all, 'list_type'));

console.log('\n=== register_status 분포 (상위 10) ===');
console.table(bucket(all, 'register_status').slice(0, 10));

console.log('\n=== providing_scope 분포 ===');
console.table(bucket(all, 'providing_scope'));

console.log('\n=== is_deleted 분포 ===');
console.table(bucket(all, 'is_deleted'));

console.log('\n=== is_requested_data 분포 ===');
console.table(bucket(all, 'is_requested_data'));

// id 중복 확인
const ids = new Set();
let dup = 0;
for (const r of all) {
  if (ids.has(r.id)) dup++;
  ids.add(r.id);
}
console.log(`\n=== 중복 id 검사 ===`);
console.log(`유니크 id: ${ids.size.toLocaleString()}건`);
console.log(`중복 발생: ${dup.toLocaleString()}건`);
