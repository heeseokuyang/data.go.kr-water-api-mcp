// 자동 분류 1차 패스 — 명백한 패턴만 자동 라벨링
// 입력: water-core-candidates.json (626건)
// 출력: water-core-judged-auto.json
//
// 라벨:
//   PICK      = 명백히 코어 (국가/광역 핵심 기관 + 도메인 다중 매칭)
//   MAYBE     = 사람 또는 LLM 판단 필요 (광역지자체, 시리즈 묶음 대표 등)
//   SKIP_FP   = 키워드 단순 매칭 (도메인 외, 명백)
//   SKIP_LOCAL= 시군구 단위 (광역 STANDARD에서 커버됨)
//   SKIP_GEO  = WMS/WFS/지도 레이어 (MCP 도구 부적합)
//   SKIP_SERIES = 동일 desc 시리즈의 중복 (대표 1건 외)
//   UNCERTAIN = 자동 규칙으로 결론 못 냄 → 다음 LLM 패스 대상
//
// LLM이 다음 단계에서 판독할 대상 = UNCERTAIN + MAYBE

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../water-core-candidates.json', import.meta.url));
const OUT = fileURLToPath(new URL('../water-core-judged-auto.json', import.meta.url));

const data = JSON.parse(await readFile(SRC, 'utf-8'));

// ───── 분류 규칙 ─────

// 1) 시군구 단위 = 광역/표준에서 대체 가능 → SKIP_LOCAL
const SI_GUN_GU_PATTERNS = [
  // 시·군·구 단위 식별 — "광역 + 공백 + 시/군/구" 패턴
  /\s(시|군|구)$/,                          // "경기도 광명시"
  /\s\S+(시|군|구)$/,                       // 시군구 한 단어
  /도시개발공사$/,                          // "김해시도시개발공사"
  /공공시설관리공단$/,                      // "대구공공시설관리공단"
];
function isSiGunGu(org) {
  if (!org) return false;
  // 광역시도 단독은 SKIP_LOCAL 아님
  const meta = /^(서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원도|강원특별자치도|충청북도|충청남도|전라북도|전북특별자치도|전라남도|경상북도|경상남도|제주특별자치도)$/;
  if (meta.test(org.trim())) return false;
  // 광역 + 시군구 (예: "경기도 광명시")
  if (/(시|군|구)\s*$/.test(org) && /\s/.test(org)) return true;
  // 시군구 산하 공사·공단·도시개발 등
  if (/도시개발공사|공공시설관리공단/.test(org)) return true;
  return false;
}

// 2) 명백 도메인 외부 (fp)
const PENALTY_ORGS = [
  '농산물품질관리원',
  '국제방송교류재단',
  '금융위원회',
  '체육진흥공단',
  '국세청',
  '병무청',
  '중앙선거관리위원회',
  '국회사무처',
  '국회 국회사무처',
  '국방부',
  '교육부',
  '문화체육관광부',
  '방송통신',
  '관세청',
  '특허청',
  '통계청',
  '여성가족부',
  '법무부',
  '대법원',
  '대검찰청',
];

// 3) WMS/WFS 지도 레이어 (제목 기준)
function isGeoLayer(title) {
  return /\(WMS\/WFS\)|WMS|WFS|지도$|레이어|국토지리|토양도|지하수정보도|토양환경정보도|농업기반시설도|골프장현황도|영농여건불리농지도|중권역|대권역|표준권역|단층$/.test(title);
}

// 4) 매우 약한 매칭 (단일 키워드 + fp 의심)
function isWeakSingleFp(item) {
  const kws = item.matched_keywords || [];
  if (kws.length !== 1) return false;
  const kw = kws[0];
  // "제방" 단독 + 도메인 외부 분류 → fp 매우 의심
  if (kw === '제방' && (item.category_nm === '교통물류' || item.category_nm === '산업고용' || item.category_nm === '문화관광' || item.category_nm === '과학기술' || item.category_nm === '재정금융')) return true;
  // "방조제" 단독 + 도메인 외부
  if (kw === '방조제' && (item.category_nm === '재정금융' || item.category_nm === '문화관광')) return true;
  // "우수관" 단독 + 농산물·농림
  if (kw === '우수관' && /농산물|농림/.test(item.org_nm || '')) return true;
  // "정수" 단독 + 행정/선거/체육
  if (kw === '정수' && (item.category_nm === '공공행정' || /선거|체육|국회/.test(item.org_nm || ''))) return true;
  return false;
}

// 5) 핵심 PICK 패턴
const STRONG_ORG_PATTERNS = [
  /^한국수자원공사$/,
  /^한국환경공단$/,
  /국립환경과학원/,
  /한강홍수통제소|낙동강홍수통제소|영산강홍수통제소|금강홍수통제소/,
  /^한국농어촌공사$/,
  /국립해양조사원/,
  /^해양환경공단$/,
];
function isStrongOrg(org) {
  return STRONG_ORG_PATTERNS.some(re => re.test(org || ''));
}

// 6) 시리즈 묶음 — 동일 org + 거의 동일 desc(앞 80자) → 시리즈로 간주
function seriesKey(item) {
  return `${item.org_nm}::${(item.description || '').slice(0, 80)}`;
}

// ───── 적용 ─────

const items = [...data.items];

// 시리즈 그룹핑
const seriesMap = new Map();
for (const it of items) {
  const k = seriesKey(it);
  if (!seriesMap.has(k)) seriesMap.set(k, []);
  seriesMap.get(k).push(it);
}

function judge(it) {
  const title = it.title || '';
  const org = it.org_nm || '';
  const kws = it.matched_keywords || [];

  // 외부 도메인 (penalty)
  if (PENALTY_ORGS.some(p => org.includes(p))) {
    return { label: 'SKIP_FP', reason: '도메인 외부 기관' };
  }
  // 단일 fp
  if (isWeakSingleFp(it)) {
    return { label: 'SKIP_FP', reason: `단일 키워드(${kws[0]}) fp 의심` };
  }
  // WMS/WFS 지도 레이어
  if (isGeoLayer(title)) {
    return { label: 'SKIP_GEO', reason: '지도/WMS/WFS — MCP 도구 부적합' };
  }
  // 시군구 단위
  if (it.list_type === 'API' || it.list_type === 'OPEN API') {
    if (isSiGunGu(org)) {
      return { label: 'SKIP_LOCAL', reason: '시군구 단위 — 광역/STANDARD로 대체 가능' };
    }
  }
  // 시리즈 중복 (대표 1건 외 SKIP_SERIES)
  const seriesGroup = seriesMap.get(seriesKey(it));
  if (seriesGroup && seriesGroup.length > 1) {
    // 시리즈 안에서 첫 항목만 대표
    const first = [...seriesGroup].sort((a, b) => (a.id || '').localeCompare(b.id || ''))[0];
    if (first.id !== it.id) {
      return { label: 'SKIP_SERIES', reason: `시리즈 중복 (대표: ${first.id} - ${first.title.slice(0, 40)})`, series_count: seriesGroup.length };
    }
  }
  // STANDARD = 우리 도메인 명확하면 PICK
  if (it.list_type === 'STANDARD') {
    const fpTitles = ['전국주차장', '전국세차장', '전국교량', '전국거주자우선주차'];
    if (fpTitles.some(t => title.includes(t))) {
      return { label: 'SKIP_FP', reason: '표준 fp (글자 매칭)' };
    }
    return { label: 'PICK', reason: '표준데이터셋 도메인 명확' };
  }
  // 강한 기관 + 매칭 키워드 3개 이상
  if (isStrongOrg(org) && kws.length >= 3) {
    return { label: 'PICK', reason: `핵심 기관 + 키워드 ${kws.length}개 매칭` };
  }
  // 광역시도 단위
  const isMeta = /^(서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원도|강원특별자치도|충청북도|충청남도|전라북도|전북특별자치도|전라남도|경상북도|경상남도|제주특별자치도)$/.test(org.trim());
  if (isMeta) {
    if (kws.length >= 3) return { label: 'MAYBE', reason: '광역지자체 + 키워드 다수' };
    return { label: 'MAYBE', reason: '광역지자체 + 약한 매칭' };
  }
  // 강한 기관 단순 매칭
  if (isStrongOrg(org)) {
    return { label: 'PICK', reason: '핵심 기관' };
  }
  // 그 외 = UNCERTAIN (LLM 판독 필요)
  return { label: 'UNCERTAIN', reason: 'LLM 판독 필요' };
}

const labeled = items.map(it => ({ ...it, ...judge(it) }));

// 통계
const stats = {};
for (const it of labeled) stats[it.label] = (stats[it.label] || 0) + 1;

// 핵심 분포: 라벨 × 기관 Top 10
const labelByOrg = {};
for (const it of labeled) {
  const k = it.label;
  if (!labelByOrg[k]) labelByOrg[k] = new Map();
  labelByOrg[k].set(it.org_nm, (labelByOrg[k].get(it.org_nm) || 0) + 1);
}

const summary = {
  generated_at: new Date().toISOString(),
  total: labeled.length,
  stats,
  rules_used: ['SKIP_FP(외부기관|단일fp)','SKIP_GEO(WMS/WFS)','SKIP_LOCAL(시군구)','SKIP_SERIES(중복시리즈)','PICK(강한기관|표준)','MAYBE(광역지자체)','UNCERTAIN(LLM필요)'],
};

await writeFile(OUT, JSON.stringify({ summary, items: labeled }, null, 2), 'utf-8');

console.log('=== 자동 분류 결과 ===');
console.log(`총 ${labeled.length}건`);
console.log(stats);
console.log();
console.log('=== 각 라벨 Top 5 기관 ===');
for (const label of ['PICK','MAYBE','UNCERTAIN','SKIP_LOCAL','SKIP_SERIES','SKIP_GEO','SKIP_FP']) {
  const m = labelByOrg[label] || new Map();
  const top = [...m.entries()].sort((a,b)=>b[1]-a[1]).slice(0, 5);
  console.log(`${label}: ${top.map(([k,v])=>`${k}(${v})`).join(', ')}`);
}
console.log(`\nsaved: ${OUT}`);
