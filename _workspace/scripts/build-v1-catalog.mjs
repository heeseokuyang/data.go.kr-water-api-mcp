// v1 카탈로그 통합 — 297건 모두 단일 인덱스 + 통계
// 입력: swagger/, parsed-spec/, external-spec/
// 출력:
//   _workspace/v1-catalog.json   (전체 인덱스 + 메타)
//   _workspace/v1-catalog.md     (사람용 요약)

import { readFile, writeFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SW = fileURLToPath(new URL('../swagger/', import.meta.url));
const PARSED = fileURLToPath(new URL('../parsed-spec/', import.meta.url));
const EXT = fileURLToPath(new URL('../external-spec/', import.meta.url));
const FINAL = JSON.parse(await readFile(fileURLToPath(new URL('../water-core-final.json', import.meta.url)), 'utf-8'));
const itemById = new Map(FINAL.items.map(x => [x.id, x]));

const OUT_JSON = fileURLToPath(new URL('../v1-catalog.json', import.meta.url));
const OUT_MD = fileURLToPath(new URL('../v1-catalog.md', import.meta.url));

const swIds = new Set((await readdir(SW)).map(f => f.replace('.json', '')));
const parsedIds = new Set((await readdir(PARSED)).map(f => f.replace('.json', '')));
const extIds = new Set((await readdir(EXT)).map(f => f.replace('.json', '')));

// 각 ID의 호출 가능 정보 + spec 위치
const entries = [];
for (const it of FINAL.items) {
  if (it.final_judgment !== 'PICK') continue;
  const id = it.id;
  let source, specPath, callable;
  if (swIds.has(id)) {
    source = 'swagger';
    specPath = `swagger/${id}.json`;
    callable = true;
  } else if (parsedIds.has(id)) {
    source = 'parsed-spec';
    specPath = `parsed-spec/${id}.json`;
    callable = true;
  } else if (extIds.has(id)) {
    // external-spec — 풍부 vs 메타만 구분
    const spec = JSON.parse(await readFile(EXT + id + '.json', 'utf-8'));
    source = spec.source || 'external-spec';
    specPath = `external-spec/${id}.json`;
    callable = spec.completion_status !== 'metadata-only';
  } else {
    source = 'missing';
    specPath = null;
    callable = false;
  }
  entries.push({
    id, title: it.title, org_nm: it.org_nm, list_type: it.list_type, category_nm: it.category_nm,
    matched_keywords: it.matched_keywords, view_cnt: it.view_cnt,
    source, spec_path: specPath, callable,
  });
}

// 통계
const stats = { total: entries.length, callable: 0, meta_only: 0, by_source: {}, by_org: {} };
for (const e of entries) {
  if (e.callable) stats.callable++; else stats.meta_only++;
  stats.by_source[e.source] = (stats.by_source[e.source] || 0) + 1;
  stats.by_org[e.org_nm] = (stats.by_org[e.org_nm] || 0) + 1;
}

await writeFile(OUT_JSON, JSON.stringify({
  generated_at: new Date().toISOString(),
  stats,
  entries,
}, null, 2), 'utf-8');

// 사람용 md
const md = [];
md.push(`# v1 카탈로그 — 297건 통합 인덱스`);
md.push(``);
md.push(`생성: ${new Date().toISOString().slice(0,10)}`);
md.push(``);
md.push(`## 통계`);
md.push(``);
md.push(`| 구분 | 건수 |`);
md.push(`|---|---:|`);
md.push(`| 전체 | ${stats.total} |`);
md.push(`| 호출 가능 (명세 풍부) | ${stats.callable} |`);
md.push(`| 메타만 (v2 보강 대상) | ${stats.meta_only} |`);
md.push(``);
md.push(`## 명세 소스별`);
md.push(``);
md.push(`| 소스 | 건수 |`);
md.push(`|---|---:|`);
for (const [k, v] of Object.entries(stats.by_source).sort((a, b) => b[1] - a[1])) {
  md.push(`| ${k} | ${v} |`);
}
md.push(``);
md.push(`## 기관별 (Top 15)`);
md.push(``);
md.push(`| 기관 | 건수 |`);
md.push(`|---|---:|`);
for (const [k, v] of Object.entries(stats.by_org).sort((a, b) => b[1] - a[1]).slice(0, 15)) {
  md.push(`| ${k} | ${v} |`);
}
md.push(``);
md.push(`## 호출 가능 목록 (${stats.callable}건)`);
md.push(``);
md.push(`| id | 제목 | 기관 | 소스 |`);
md.push(`|---|---|---|---|`);
for (const e of entries.filter(x => x.callable).sort((a, b) => (b.view_cnt || 0) - (a.view_cnt || 0))) {
  md.push(`| ${e.id} | ${e.title.slice(0, 60)} | ${e.org_nm} | ${e.source} |`);
}
md.push(``);
md.push(`## 메타만 목록 (${stats.meta_only}건 — v2 보강 대상)`);
md.push(``);
md.push(`| id | 제목 | 기관 |`);
md.push(`|---|---|---|`);
for (const e of entries.filter(x => !x.callable)) {
  md.push(`| ${e.id} | ${e.title.slice(0, 60)} | ${e.org_nm} |`);
}

await writeFile(OUT_MD, md.join('\n'), 'utf-8');

console.log('=== v1 카탈로그 통합 완료 ===');
console.log(`총 ${stats.total}건 (호출 가능 ${stats.callable} / 메타만 ${stats.meta_only})`);
console.log();
console.log('소스별:');
for (const [k, v] of Object.entries(stats.by_source).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${v.toString().padStart(3)}건  ${k}`);
}
console.log();
console.log('기관별 Top 10:');
for (const [k, v] of Object.entries(stats.by_org).sort((a, b) => b[1] - a[1]).slice(0, 10)) {
  console.log(`  ${v.toString().padStart(3)}건  ${k}`);
}
console.log();
console.log(`saved: ${OUT_JSON}`);
console.log(`saved: ${OUT_MD}`);
