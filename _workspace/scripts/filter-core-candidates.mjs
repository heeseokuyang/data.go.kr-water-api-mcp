// ② 단계: standard + OPEN API 합본에서 38 키워드 재필터링 (잡음 결합어 마스킹)
// 입력:
//   _workspace/datago-catalog-all.json      (95,898건 — DATA/OPEN API/STANDARD)
//   _workspace/datago-catalog-standard.json (12,631건 — 표준 300개의 지자체별 인스턴스)
// 출력:
//   _workspace/water-core-candidates.json   (필터링 결과)
//   _workspace/water-core-candidates.md     (사람용 요약)
//
// 원칙:
// - MCP 후보 = all.json의 list_type ∈ {OPEN API, STANDARD} 만
//   (표준 300개의 시군구별 인스턴스 12,631건은 표준 그룹(list_id) 단위로 묶어 instance_count로 표시)
// - swagger_json_url 보유 = 호출 가능성 ↑ (우선순위 높음)

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ALL = fileURLToPath(new URL('../datago-catalog-all.json', import.meta.url));
const STD = fileURLToPath(new URL('../datago-catalog-standard.json', import.meta.url));
const OUT_JSON = fileURLToPath(new URL('../water-core-candidates.json', import.meta.url));
const OUT_MD = fileURLToPath(new URL('../water-core-candidates.md', import.meta.url));

const KEYWORDS = [
  '상수도','하수도','수도사업','수도관','관로',
  '정수장','정수','하수처리','취수','폐수','오수',
  '저수지','댐','하천','용수','지하수','수자원','다기능보',
  '빗물','우수관','정화조','분뇨','펌프장','배수지',
  '수질','비점오염',
  '측정망','관측소',
  '재이용','중수도','해수담수화','가압장',
  '홍수','수문','제방',
  '양수장','방조제','농업용수',
];

// 잡음 결합어 — 검색 텍스트에서 미리 마스킹해 fp 차단
const NOISE_CONTEXTS = [
  '물류','물가','물품','물량','물건','농산물','수산물','축산물','광물','폐기물',
  '곡물','구조물','오염물질','잔류물','용수철','정수기','정수처리장은 제외',  // 정수기는 키워드 '정수'의 fp
];

function matchKeywords(text) {
  if (!text) return [];
  let scrubbed = text;
  for (const n of NOISE_CONTEXTS) scrubbed = scrubbed.split(n).join(' '.repeat(n.length));
  const hits = new Set();
  for (const kw of KEYWORDS) if (scrubbed.includes(kw)) hits.add(kw);
  return [...hits];
}

function bump(map, k) { if (k) map.set(k, (map.get(k) || 0) + 1); }
function topN(map, n) { return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n); }

const all = JSON.parse(await readFile(ALL, 'utf-8'));
const std = JSON.parse(await readFile(STD, 'utf-8'));

// 표준 instance_count: list_id 별 인스턴스 수 (standard.json 기반)
const stdInstanceCount = new Map();
for (const it of std) bump(stdInstanceCount, it.list_id);

// 필터 대상: OPEN API + STANDARD 만
const pool = all.filter(it => it.list_type === 'OPEN API' || it.list_type === 'STANDARD');

const matched = [];
for (const it of pool) {
  const bag = [it.title || '', it.desc || '', it.keywords || '', it.category_nm || '', it.new_category_nm || ''].join(' ');
  const hits = matchKeywords(bag);
  if (hits.length === 0) continue;

  const hasSwagger = !!(it.swagger_json_url && it.swagger_json_url !== '-' && it.swagger_json_url.startsWith('http'));
  matched.push({
    id: it.id,
    list_type: it.list_type,
    title: it.title,
    org_nm: it.org_nm,
    category_nm: it.new_category_nm || it.category_nm,
    keywords: it.keywords,
    description: (it.desc || '').slice(0, 300),
    page_url: it.page_url,
    swagger_json_url: hasSwagger ? it.swagger_json_url : null,
    has_swagger: hasSwagger,
    view_cnt: it.view_cnt,
    download_cnt: it.download_cnt,
    updated_at: it.updated_at,
    matched_keywords: hits,
    instance_count: it.list_type === 'STANDARD' ? (stdInstanceCount.get(it.id) || 0) : null,
  });
}

// 정렬: STANDARD 먼저, 그 다음 OPEN API w/ swagger, 그 다음 OPEN API 그외. 각각은 view_cnt desc.
matched.sort((a, b) => {
  const rank = (x) => x.list_type === 'STANDARD' ? 0 : x.has_swagger ? 1 : 2;
  const r = rank(a) - rank(b);
  if (r !== 0) return r;
  return (b.view_cnt || 0) - (a.view_cnt || 0);
});

// 분포 집계
const byType = new Map();
const byOrg = new Map();
const byCat = new Map();
const byKw = new Map();
const swCnt = { yes: 0, no: 0 };
for (const it of matched) {
  bump(byType, it.list_type);
  bump(byOrg, it.org_nm);
  bump(byCat, it.category_nm);
  for (const kw of it.matched_keywords) bump(byKw, kw);
  if (it.has_swagger) swCnt.yes++; else swCnt.no++;
}

await writeFile(OUT_JSON, JSON.stringify({
  fetched_at: new Date().toISOString(),
  source_files: ['datago-catalog-all.json', 'datago-catalog-standard.json'],
  pool_total: pool.length,
  pool_breakdown: { 'OPEN API': pool.filter(x => x.list_type === 'OPEN API').length, STANDARD: pool.filter(x => x.list_type === 'STANDARD').length },
  matched_count: matched.length,
  matched_breakdown: { 'OPEN API': matched.filter(x => x.list_type === 'OPEN API').length, STANDARD: matched.filter(x => x.list_type === 'STANDARD').length },
  swagger: { yes: swCnt.yes, no: swCnt.no },
  keywords: KEYWORDS,
  noise_filters: NOISE_CONTEXTS,
  items: matched,
}, null, 2), 'utf-8');

const md = [];
md.push(`# 물 시설 MCP — 코어 후보 (${new Date().toISOString().slice(0,10)})`);
md.push('');
md.push(`풀(OPEN API + STANDARD): **${pool.length}건** → 38 키워드 매칭: **${matched.length}건**`);
md.push(`- OPEN API: ${matched.filter(x => x.list_type === 'OPEN API').length} / ${pool.filter(x => x.list_type === 'OPEN API').length}`);
md.push(`- STANDARD: ${matched.filter(x => x.list_type === 'STANDARD').length} / ${pool.filter(x => x.list_type === 'STANDARD').length}`);
md.push(`- swagger URL 보유: **${swCnt.yes}건** / 미보유: ${swCnt.no}건`);
md.push('');
md.push('## 분포');
md.push('');
md.push('### 분류 (new_category_nm)');
for (const [k, v] of topN(byCat, 15)) md.push(`- ${k} — ${v}`);
md.push('');
md.push('### 제공기관 Top 20');
for (const [k, v] of topN(byOrg, 20)) md.push(`- ${k} — ${v}`);
md.push('');
md.push('### 키워드 hit 수');
for (const [k, v] of topN(byKw, 38)) md.push(`- ${k} — ${v}`);
md.push('');
md.push('## STANDARD 매칭 (표준 그룹 전체)');
md.push('');
md.push('| id | 표준명 | 제공기관(대표) | 시군구 인스턴스 수 | 매칭 키워드 |');
md.push('|---|---|---|---:|---|');
for (const it of matched.filter(x => x.list_type === 'STANDARD')) {
  md.push(`| ${it.id} | ${it.title} | ${it.org_nm || '-'} | ${it.instance_count} | ${it.matched_keywords.join(', ')} |`);
}
md.push('');
md.push('## OPEN API w/ swagger — 상위 30 (view_cnt 순)');
md.push('');
md.push('| id | 제목 | 제공기관 | 분류 | 조회수 | 매칭 키워드 |');
md.push('|---|---|---|---|---:|---|');
for (const it of matched.filter(x => x.list_type === 'OPEN API' && x.has_swagger).slice(0, 30)) {
  md.push(`| ${it.id} | ${it.title} | ${it.org_nm || '-'} | ${it.category_nm || '-'} | ${it.view_cnt || 0} | ${it.matched_keywords.join(', ')} |`);
}

await writeFile(OUT_MD, md.join('\n'), 'utf-8');
console.log(md.join('\n'));
