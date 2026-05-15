// 수집된 연계데이터 3,781건을 38 키워드 + 제공기관 + 분류 기준으로 분석
// 입력: _workspace/datago-catalog-linked.json
// 출력: _workspace/datago-catalog-linked-filtered.json
//       _workspace/datago-catalog-linked-summary.md (콘솔에도 출력)

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../datago-catalog-linked.json', import.meta.url));
const OUT_FILTERED = fileURLToPath(new URL('../datago-catalog-linked-filtered.json', import.meta.url));
const OUT_SUMMARY = fileURLToPath(new URL('../datago-catalog-linked-summary.md', import.meta.url));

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

// "물류" 같은 잡음 패턴: 단순 keyword.includes 만 쓰면 농수산물·수출입·물류·물가 등 fp 가 많다.
// 그래서 좌우 경계를 약하게 두는 단어 boundary 휴리스틱 적용:
// - 키워드가 한자/한글이라 word boundary 가 의미 없음 → 대신 결합 단어로 잡음 거르기.
// 잡음 결합어: '물류', '물가', '물품', '물량', '물건', '농산물', '수산물', '축산물', '광물', '폐기물'
const NOISE_CONTEXTS = ['물류','물가','물품','물량','물건','농산물','수산물','축산물','광물','폐기물','곡물','구조물','오염물질','잔류물'];

function matchKeywords(text) {
  if (!text) return [];
  const hits = new Set();
  // 우선 잡음 결합어를 마스킹해 두고 검색
  let scrubbed = text;
  for (const n of NOISE_CONTEXTS) {
    scrubbed = scrubbed.split(n).join(' '.repeat(n.length));
  }
  for (const kw of KEYWORDS) {
    if (scrubbed.includes(kw)) hits.add(kw);
  }
  return [...hits];
}

function bumpKey(map, key) {
  if (!key) return;
  map.set(key, (map.get(key) || 0) + 1);
}

function topN(map, n) {
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}

const json = JSON.parse(await readFile(SRC, 'utf-8'));
const items = json.items;

const filtered = [];
const byProvider = new Map();
const byClass = new Map();
const bySource = new Map();
const byKeyword = new Map();

const providerAll = new Map();
const classAll = new Map();
const sourceAll = new Map();

for (const it of items) {
  bumpKey(providerAll, it.provider_platform);
  bumpKey(classAll, it.classification);
  bumpKey(sourceAll, it.source_type);

  // title + description + meta.키워드 합쳐서 검색
  const bag = [
    it.title || '',
    it.description || '',
    it.meta && (it.meta['키워드'] || ''),
  ].join(' ');
  const hits = matchKeywords(bag);
  if (hits.length === 0) continue;

  filtered.push({ ...it, matched_keywords: hits });
  bumpKey(byProvider, it.provider_platform);
  bumpKey(byClass, it.classification);
  bumpKey(bySource, it.source_type);
  for (const kw of hits) bumpKey(byKeyword, kw);
}

await writeFile(OUT_FILTERED, JSON.stringify({
  fetched_at: json.fetched_at,
  source: json.source,
  total_in_source: items.length,
  keywords: KEYWORDS,
  noise_filters: NOISE_CONTEXTS,
  matched_count: filtered.length,
  items: filtered,
}, null, 2), 'utf-8');

const md = [];
md.push(`# 연계데이터 카탈로그 분석 — ${new Date().toISOString().slice(0,10)}`);
md.push('');
md.push(`전체: **${items.length}건** / 38 키워드 매칭(잡음 제거 후): **${filtered.length}건**`);
md.push('');
md.push('## 전체 분포 (3,781건 기준)');
md.push('');
md.push('### 제공기관(플랫폼) Top 15');
for (const [k, v] of topN(providerAll, 15)) md.push(`- ${k} — ${v}`);
md.push('');
md.push('### 분류체계 Top 10');
for (const [k, v] of topN(classAll, 10)) md.push(`- ${k} — ${v}`);
md.push('');
md.push('### 소스타입(One-윈도우 등) Top 10');
for (const [k, v] of topN(sourceAll, 10)) md.push(`- ${k} — ${v}`);
md.push('');
md.push('## 매칭 결과 (필터링된 항목 기준)');
md.push('');
md.push('### 키워드별 hit 수');
for (const [k, v] of topN(byKeyword, 38)) md.push(`- ${k} — ${v}`);
md.push('');
md.push('### 매칭 항목의 제공기관(플랫폼) Top 15');
for (const [k, v] of topN(byProvider, 15)) md.push(`- ${k} — ${v}`);
md.push('');
md.push('### 매칭 항목의 분류 Top 10');
for (const [k, v] of topN(byClass, 10)) md.push(`- ${k} — ${v}`);
md.push('');
md.push('### 매칭 항목의 소스타입 분포');
for (const [k, v] of topN(bySource, 10)) md.push(`- ${k} — ${v}`);
md.push('');
md.push('## 샘플 (처음 10건)');
md.push('');
for (const it of filtered.slice(0, 10)) {
  md.push(`- **${it.title}**  `);
  md.push(`  ${it.classification || '-'} · ${it.provider_platform || '-'} · ${it.source_type || '-'}  `);
  md.push(`  키워드: ${it.matched_keywords.join(', ')}`);
}

const summary = md.join('\n');
await writeFile(OUT_SUMMARY, summary, 'utf-8');

console.log(summary);
