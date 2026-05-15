// 8 batch 판독 결과 합본 + 사용자 검토용 .md 생성
// 입력: _workspace/judged/batch-01.json ~ batch-08.json
// 출력:
//   _workspace/water-core-judged.json       (전수 합본, JSON)
//   _workspace/water-core-judged.md         (사용자 검토용, 라벨 × 기관별 그룹화)
//
// .md 구조:
//   - 요약 통계
//   - PICK 217건  (기관별, ★ 표시)
//   - MAYBE 160건  (기관별, 사용자 결정 영역)
//   - SKIP 249건  (간략 — fp 이유)

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const BATCH_DIR = fileURLToPath(new URL('../judged/', import.meta.url));
const CAND = fileURLToPath(new URL('../water-core-candidates.json', import.meta.url));
const OUT_JSON = fileURLToPath(new URL('../water-core-judged.json', import.meta.url));
const OUT_MD = fileURLToPath(new URL('../water-core-judged.md', import.meta.url));

// 모든 batch 읽기
const batches = [];
for (let i = 1; i <= 8; i++) {
  const fn = BATCH_DIR + `batch-${String(i).padStart(2, '0')}.json`;
  const data = JSON.parse(await readFile(fn, 'utf-8'));
  batches.push(data);
}

// 합치기
const allItems = [];
for (const b of batches) for (const it of b.items) allItems.push(it);

// 원본 카탈로그(swagger·view·desc 등 풍부 정보) 매핑
const cand = JSON.parse(await readFile(CAND, 'utf-8'));
const candById = new Map();
for (const it of cand.items) candById.set(it.id, it);

// 합본: judged + 원본 메타 머지
const merged = allItems.map(j => {
  const c = candById.get(j.id) || {};
  return {
    id: j.id,
    judgment: j.judgment,
    reason: j.reason,
    org_nm: j.org || c.org_nm,
    title: c.title || j.title,
    list_type: c.list_type,
    category_nm: c.category_nm,
    matched_keywords: c.matched_keywords || [],
    has_swagger: !!c.has_swagger,
    swagger_json_url: c.swagger_json_url,
    page_url: c.page_url,
    view_cnt: c.view_cnt,
    updated_at: c.updated_at,
    description: c.description,
  };
});

// 통계
const stats = {};
for (const m of merged) stats[m.judgment] = (stats[m.judgment] || 0) + 1;

// 라벨 × 기관별 그룹핑
function groupByOrg(items) {
  const m = new Map();
  for (const it of items) {
    const k = it.org_nm || '(미상)';
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(it);
  }
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
}

const picks = merged.filter(x => x.judgment === 'PICK');
const maybes = merged.filter(x => x.judgment === 'MAYBE');
const skips = merged.filter(x => x.judgment === 'SKIP' || x.judgment === 'SKIP_SERIES' || x.judgment === 'SKIP_FP' || x.judgment === 'SKIP_GEO' || x.judgment === 'SKIP_LOCAL');

await writeFile(OUT_JSON, JSON.stringify({
  generated_at: new Date().toISOString(),
  total: merged.length,
  stats,
  items: merged,
}, null, 2), 'utf-8');

const md = [];
md.push(`# 물 시설 MCP — LLM 판독 결과 (전수 626건)`);
md.push(``);
md.push(`생성: ${new Date().toISOString().slice(0,10)}`);
md.push(``);
md.push(`## 요약`);
md.push(``);
md.push(`| 라벨 | 건수 | 비고 |`);
md.push(`|---|---:|---|`);
md.push(`| **PICK** | ${picks.length} | 우리 도메인 명확 + 실데이터 → MCP 도구 후보 |`);
md.push(`| **MAYBE** | ${maybes.length} | 도메인 일부 + 중복/행정/가장자리 → 사용자 결정 |`);
md.push(`| **SKIP** | ${skips.length} | 도메인 외 / fp / 지도레이어 / 중복시리즈 |`);
md.push(`| **합계** | ${merged.length} | |`);
md.push(``);

// PICK 의 swagger 보유 분포
const pickSw = picks.filter(x => x.has_swagger).length;
md.push(`PICK 중 swagger 보유: **${pickSw}건** / 미보유: ${picks.length - pickSw}건`);
md.push(``);

// PICK 섹션
md.push(`---`);
md.push(``);
md.push(`## ✅ PICK ${picks.length}건 — 기관별`);
md.push(``);
md.push(`> 사용자 검토 가이드: 이 영역은 기본적으로 모두 코어 후보. 빼고 싶은 것이 있으면 ID 알려주세요.`);
md.push(``);

const picksByOrg = groupByOrg(picks);
for (const [org, items] of picksByOrg) {
  md.push(`### ${org} (${items.length}건)`);
  md.push(``);
  md.push(`| id | 제목 | swagger | view | 키워드 | 이유 |`);
  md.push(`|---|---|:-:|---:|---|---|`);
  for (const it of items) {
    const sw = it.has_swagger ? '✅' : '-';
    const v = (it.view_cnt || 0).toLocaleString();
    const kw = (it.matched_keywords || []).slice(0, 5).join(', ');
    md.push(`| ${it.id} | ${it.title} | ${sw} | ${v} | ${kw} | ${it.reason} |`);
  }
  md.push(``);
}

// MAYBE 섹션
md.push(`---`);
md.push(``);
md.push(`## ⚠️ MAYBE ${maybes.length}건 — 사용자 결정 영역`);
md.push(``);
md.push(`> 이 영역이 사용자가 가장 봐야 하는 곳. PICK 으로 올릴 것 / SKIP 으로 내릴 것 결정.`);
md.push(``);

const maybesByOrg = groupByOrg(maybes);
for (const [org, items] of maybesByOrg) {
  md.push(`### ${org} (${items.length}건)`);
  md.push(``);
  md.push(`| id | 제목 | swagger | view | 이유 |`);
  md.push(`|---|---|:-:|---:|---|`);
  for (const it of items) {
    const sw = it.has_swagger ? '✅' : '-';
    const v = (it.view_cnt || 0).toLocaleString();
    md.push(`| ${it.id} | ${it.title} | ${sw} | ${v} | ${it.reason} |`);
  }
  md.push(``);
}

// SKIP 섹션 (간략)
md.push(`---`);
md.push(``);
md.push(`## ❌ SKIP ${skips.length}건 — 제외 (참고용)`);
md.push(``);
md.push(`> 이 영역은 자동/수동으로 빠진 것. 빠진 이유 한 줄. PICK으로 부활시킬 것이 있으면 ID 알려주세요.`);
md.push(``);

const skipsByOrg = groupByOrg(skips);
for (const [org, items] of skipsByOrg) {
  md.push(`### ${org} (${items.length}건)`);
  for (const it of items) {
    md.push(`- \`${it.id}\` ${it.title} — ${it.reason}`);
  }
  md.push(``);
}

await writeFile(OUT_MD, md.join('\n'), 'utf-8');

// 콘솔 요약 출력
console.log(`=== 합본 완료 ===`);
console.log(`총 ${merged.length}건`);
console.log(`PICK ${picks.length} (swagger ${pickSw}) / MAYBE ${maybes.length} / SKIP ${skips.length}`);
console.log(``);
console.log(`PICK Top 10 기관:`);
for (const [org, items] of picksByOrg.slice(0, 10)) console.log(`  ${org}: ${items.length}건`);
console.log(``);
console.log(`MAYBE Top 10 기관:`);
for (const [org, items] of maybesByOrg.slice(0, 10)) console.log(`  ${org}: ${items.length}건`);
console.log(``);
console.log(`saved:`);
console.log(`  ${OUT_JSON}`);
console.log(`  ${OUT_MD}`);
