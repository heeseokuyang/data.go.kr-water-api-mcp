// 626건 매칭 결과에 점수 부여 → 상위 ~50 + STANDARD 13 shortlist 생성
// 입력:
//   _workspace/datago-catalog-all.json        (원본 풀, OPEN API + STANDARD 항목 필터링)
//   _workspace/datago-catalog-standard.json   (STANDARD 인스턴스 수 계산용)
// 출력:
//   _workspace/water-core-shortlist.json
//   _workspace/water-core-shortlist.md
//
// 점수 함수:
//   +3  swagger_json_url 보유
//   +3  핵심 도메인 기관 (수자원공사, 환경공단/과학원, 한강홍수통제소, 농어촌공사, 국립해양조사원, 해양환경공단, 기후에너지환경부)
//   +2  분류가 (환경기상 | 국토관리 | 재난안전 | 농축수산)
//   -3  도메인 외부 기관 (조달청, 농산물품질관리원, 중앙선관위, 국제방송교류재단, 금융위원회 등)
//   -2  분류가 (재정금융 | 공공행정 | 통일외교안보 | 문화관광 | 교육)
//   +1.5  핵심 키워드 매칭 (상수도/하수도/하천/수자원/지하수/수질/수문/저수지/댐/취수/정수장/관측소/측정망/수도관/관로/저수/홍수)
//   +0.5  보조 키워드 매칭 (정수/용수/오수/제방/방조제/관측소/양수장 등 — 위 핵심에 없는 나머지)
//   +log2(view_cnt+1) * 0.3  인기도 (조회수)

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ALL = fileURLToPath(new URL('../datago-catalog-all.json', import.meta.url));
const STD = fileURLToPath(new URL('../datago-catalog-standard.json', import.meta.url));
const OUT_JSON = fileURLToPath(new URL('../water-core-shortlist.json', import.meta.url));
const OUT_MD = fileURLToPath(new URL('../water-core-shortlist.md', import.meta.url));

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

const CORE_KW = new Set([
  '상수도','하수도','수도관','관로','정수장','하수처리','취수','폐수',
  '저수지','댐','하천','지하수','수자원','다기능보',
  '빗물','정화조','분뇨','펌프장','배수지','수질','비점오염',
  '측정망','관측소','재이용','중수도','해수담수화','가압장',
  '홍수','수문','양수장','방조제','농업용수','수도사업',
]);
// 보조 = KEYWORDS - CORE_KW (모호 매칭 가능): 정수, 용수, 오수, 제방, 우수관

// fp 마스킹
const NOISE_CONTEXTS = [
  '물류','물가','물품','물량','물건','농산물','수산물','축산물','광물','폐기물',
  '곡물','구조물','오염물질','잔류물','용수철','정수기','음용수','순수자원','우수관리',
  '문자문양','자연산수문양','인공물문양','수문양',
];

// 기관 가중치
const BOOST_ORG = [
  '한국수자원공사','한국환경공단','국립환경과학원','한강홍수통제소','한국농어촌공사',
  '국립해양조사원','해양환경공단','기후에너지환경부','환경부','농촌진흥청','기상청',
  '국토교통부','한국도로공사','한국상하수도협회',
];
const PENALTY_ORG = [
  '조달청','농산물품질관리원','중앙선거관리위원회','국제방송교류재단','금융위원회',
  '한국방송광고진흥공사','국세청','병무청','중앙선거관리','체육진흥공단',
];

const BOOST_CAT = new Set(['환경기상','국토관리','재난안전','농축수산']);
const PENALTY_CAT = new Set(['재정금융','공공행정','통일외교안보','문화관광','교육']);

function matchKeywords(text) {
  if (!text) return [];
  let s = text;
  for (const n of NOISE_CONTEXTS) s = s.split(n).join(' '.repeat(n.length));
  const hits = new Set();
  for (const kw of KEYWORDS) if (s.includes(kw)) hits.add(kw);
  return [...hits];
}

function scoreItem(it, hits) {
  let score = 0;
  if (it.swagger_json_url && it.swagger_json_url !== '-' && it.swagger_json_url.startsWith('http')) score += 3;

  const org = it.org_nm || '';
  if (BOOST_ORG.some(b => org.includes(b))) score += 3;
  if (PENALTY_ORG.some(b => org.includes(b))) score -= 3;

  const cat = it.new_category_nm || it.category_nm || '';
  if (BOOST_CAT.has(cat)) score += 2;
  if (PENALTY_CAT.has(cat)) score -= 2;

  for (const kw of hits) {
    if (CORE_KW.has(kw)) score += 1.5;
    else score += 0.5;
  }

  score += Math.log2((it.view_cnt || 0) + 1) * 0.3;

  return Math.round(score * 100) / 100;
}

function bump(map, k) { if (k) map.set(k, (map.get(k) || 0) + 1); }
function topN(map, n) { return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n); }

const all = JSON.parse(await readFile(ALL, 'utf-8'));
const std = JSON.parse(await readFile(STD, 'utf-8'));

const stdInstanceCount = new Map();
for (const it of std) bump(stdInstanceCount, it.list_id);

const pool = all.filter(it => it.list_type === 'OPEN API' || it.list_type === 'STANDARD');

const matched = [];
for (const it of pool) {
  const bag = [it.title || '', it.desc || '', it.keywords || '', it.category_nm || '', it.new_category_nm || ''].join(' ');
  const hits = matchKeywords(bag);
  if (hits.length === 0) continue;
  const hasSwagger = !!(it.swagger_json_url && it.swagger_json_url !== '-' && it.swagger_json_url.startsWith('http'));
  const score = scoreItem(it, hits);
  matched.push({
    id: it.id,
    list_type: it.list_type,
    title: it.title,
    org_nm: it.org_nm,
    category_nm: it.new_category_nm || it.category_nm,
    keywords: it.keywords,
    description: (it.desc || '').slice(0, 280),
    page_url: it.page_url,
    swagger_json_url: hasSwagger ? it.swagger_json_url : null,
    has_swagger: hasSwagger,
    view_cnt: it.view_cnt,
    updated_at: it.updated_at,
    matched_keywords: hits,
    score,
    instance_count: it.list_type === 'STANDARD' ? (stdInstanceCount.get(it.id) || 0) : null,
  });
}

matched.sort((a, b) => b.score - a.score);

// shortlist 추출
const standards = matched.filter(x => x.list_type === 'STANDARD');
const openapis = matched.filter(x => x.list_type === 'OPEN API');
const topOpenapi = openapis.slice(0, 50);

const shortlist = {
  generated_at: new Date().toISOString(),
  total_matched: matched.length,
  standards_all: standards.length,
  openapi_top: topOpenapi.length,
  scoring: {
    swagger: 3, boost_org: 3, penalty_org: -3, boost_cat: 2, penalty_cat: -2,
    core_kw_each: 1.5, aux_kw_each: 0.5, view_factor: 'log2(view_cnt+1)*0.3',
  },
  standards,
  openapi_top_50: topOpenapi,
};

await writeFile(OUT_JSON, JSON.stringify(shortlist, null, 2), 'utf-8');

const md = [];
md.push(`# 물 시설 MCP — 코어 후보 shortlist (${new Date().toISOString().slice(0,10)})`);
md.push('');
md.push(`총 매칭(잡음제거 후): **${matched.length}건** = STANDARD ${standards.length} + OPEN API ${openapis.length}`);
md.push(`shortlist: STANDARD 전부 ${standards.length}건 + OPEN API 상위 ${topOpenapi.length}건`);
md.push('');
md.push('## 점수 정의');
md.push('| 요소 | 점수 |');
md.push('|---|---:|');
md.push('| swagger 보유 | +3 |');
md.push('| 핵심 도메인 기관 | +3 |');
md.push('| 분류: 환경기상/국토관리/재난안전/농축수산 | +2 |');
md.push('| 도메인 외부 기관 (조달청·농산물품질관리원 등) | -3 |');
md.push('| 분류: 재정금융/공공행정/문화관광/교육/통일외교안보 | -2 |');
md.push('| 핵심 키워드 매칭당 | +1.5 |');
md.push('| 보조 키워드 (정수/용수/오수/제방/우수관) | +0.5 |');
md.push('| log2(view_cnt+1) × 0.3 | (조회수) |');
md.push('');

md.push(`## STANDARD ${standards.length}건 (전수)`);
md.push('');
md.push('| 점수 | id | 표준명 | 기관 | 인스턴스 | 매칭 키워드 |');
md.push('|---:|---|---|---|---:|---|');
for (const it of standards) {
  md.push(`| ${it.score} | ${it.id} | ${it.title} | ${it.org_nm || '-'} | ${it.instance_count} | ${it.matched_keywords.join(', ')} |`);
}
md.push('');

md.push(`## OPEN API 상위 ${topOpenapi.length}건`);
md.push('');
md.push('| 순위 | 점수 | id | 제목 | 기관 | 분류 | swagger | view | 매칭 키워드 |');
md.push('|---:|---:|---|---|---|---|:-:|---:|---|');
let rank = 0;
for (const it of topOpenapi) {
  rank++;
  md.push(`| ${rank} | ${it.score} | ${it.id} | ${it.title} | ${it.org_nm || '-'} | ${it.category_nm || '-'} | ${it.has_swagger ? '✅' : '-'} | ${it.view_cnt || 0} | ${it.matched_keywords.join(', ')} |`);
}
md.push('');

md.push('## 컷오프 직후 (51~60위) 참고');
md.push('');
md.push('| 순위 | 점수 | 제목 | 기관 | 키워드 |');
md.push('|---:|---:|---|---|---|');
rank = 50;
for (const it of openapis.slice(50, 60)) {
  rank++;
  md.push(`| ${rank} | ${it.score} | ${it.title} | ${it.org_nm || '-'} | ${it.matched_keywords.join(', ')} |`);
}

await writeFile(OUT_MD, md.join('\n'), 'utf-8');
console.log(`saved: ${OUT_JSON}`);
console.log(`saved: ${OUT_MD}`);
console.log('\n--- preview ---');
console.log(md.slice(0, 90).join('\n'));
