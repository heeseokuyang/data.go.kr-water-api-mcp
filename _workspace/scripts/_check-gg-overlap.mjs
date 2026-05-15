import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ALL = JSON.parse(await readFile(fileURLToPath(new URL('../datago-catalog-all.json', import.meta.url)), 'utf-8'));
const STD = JSON.parse(await readFile(fileURLToPath(new URL('../datago-catalog-standard.json', import.meta.url)), 'utf-8'));
const FINAL = JSON.parse(await readFile(fileURLToPath(new URL('../water-core-final.json', import.meta.url)), 'utf-8'));

// 1) v1 PICK 풀에서 STANDARD 13건 (도메인 매칭)의 list_id
const pickStds = FINAL.items.filter(x => x.final_judgment === 'PICK' && x.list_type === 'STANDARD');
console.log(`=== v1 PICK 풀의 STANDARD ${pickStds.length}건 ===\n`);
for (const s of pickStds) {
  console.log(`  [${s.id}] ${s.title}`);
}

// 2) standard.json (12,631건) 안에서 list_id가 위 STANDARD에 속하는 경기도 시군구 인스턴스 모두 찾기
const targetListIds = new Set(pickStds.map(s => s.id));
const ggInstances = STD.filter(it => targetListIds.has(it.list_id) && /^경기도/.test(it.org_nm || ''));
const ggByListId = {};
for (const it of ggInstances) {
  if (!ggByListId[it.list_id]) ggByListId[it.list_id] = [];
  ggByListId[it.list_id].push(it);
}

console.log(`\n=== STANDARD 인스턴스 안의 경기도 관련 ${ggInstances.length}건 ===\n`);
const titleByListId = new Map(pickStds.map(s => [s.id, s.title]));
for (const [listId, items] of Object.entries(ggByListId)) {
  console.log(`▸ ${listId} ${titleByListId.get(listId) || ''} — 경기도 시군구 ${items.length}건`);
  for (const it of items.slice(0, 4)) {
    console.log(`    · ${it.org_nm} | ${it.title}`);
  }
  if (items.length > 4) console.log(`    · ... (외 ${items.length - 4}건)`);
}

// 3) 비교: 외부점프 39건 (경기도, B_EXTERNAL+D_OPAQUE) 의 데이터 이름 키워드
const externalGgIds = FINAL.items.filter(x => x.final_judgment === 'PICK' && /^경기도/.test(x.org_nm) && !x.has_swagger).map(x => x.id);
console.log(`\n=== 외부점프 경기도 PICK 후보 ${externalGgIds.length}건의 키워드 ===`);
const externalGg = FINAL.items.filter(x => externalGgIds.includes(x.id));

// 키워드 매핑 비교: 외부 데이터 제목 → STANDARD 키워드
const keywordsToStd = {
  '상수도': '15013114 전국상수도수질검사 / 15139217 전국상하수도요금',
  '하수도': '15139217 전국상하수도요금 / 15139206 전국하천',
  '하수처리': '(STANDARD에 정확히 매칭되는 표준 없음 — 환경기초시설정보제공[15058316] 으로 대체)',
  '하수관로': '(없음 — 경기도/시군구 자체)',
  '취수장': '(없음 — K-water 시설 정보로 대체 가능)',
  '정수장': '(없음 — K-water 실시간 수도정보로 대체 가능)',
  '약수터': '15017324 전국먹는물공동시설(약수터)',
  '배수펌프장': '15129436 전국배수펌프장',
  '하천': '15139206 전국하천',
  '빗물': '15139221 전국빗물이용시설',
  '폐수': '15139223 전국폐수배출사업장 / 15139225 전국폐수처리업체',
  '분뇨': '15155677 전국분뇨수집운반업체',
  '정화조': '15155676 전국정화조청소업체',
  '지하수': '15100057 전국지하수표준이용실태',
  '저수지': '15139218 전국저수지및댐',
  '댐': '15139218 전국저수지및댐',
  '소방용수': '15034538 전국소방용수시설',
};

console.log();
const coveredCount = {};
for (const it of externalGg) {
  let bestMatch = null;
  for (const [kw, std] of Object.entries(keywordsToStd)) {
    if (it.title.includes(kw)) { bestMatch = { kw, std }; break; }
  }
  const indicator = bestMatch ? '✅ STANDARD 커버' : '❌ STANDARD 안 됨';
  const note = bestMatch ? `${bestMatch.kw} → ${bestMatch.std}` : '';
  console.log(`  ${indicator}  [${it.id}] ${it.title.slice(0, 50)}  ${note ? '| ' + note : ''}`);
  coveredCount[bestMatch ? 'covered' : 'not'] = (coveredCount[bestMatch ? 'covered' : 'not'] || 0) + 1;
}
console.log(`\n총: STANDARD 커버 ${coveredCount.covered || 0}건 / 안 됨 ${coveredCount.not || 0}건`);
