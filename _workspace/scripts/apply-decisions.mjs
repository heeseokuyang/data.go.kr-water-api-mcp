// 사용자 결정을 LLM 판독 결과에 적용 → 최종 PICK/SKIP 확정
// 입력: water-core-judged.json (623건, PICK 232 / MAYBE 173 / SKIP 218)
// 출력:
//   _workspace/water-core-final.json   (최종 PICK 리스트 + 결정 근거)
//   _workspace/water-core-final.md     (사용자 검토용)
//
// 사용자 결정 (2026-05-13):
//   #4 김해시도시개발공사 22건         = 보수 → 전부 SKIP
//   #5 국립해양조사원 MAYBE 15건       = 보수 → 전부 SKIP
//   #6 기상청 7건                      = 표준 → 전부 PICK
//   #7 행안부 자원환경 9건             = 보수 → 전부 PICK (보수=전부 PICK 였음)
//   #8 행안부 통계연보 11~12건         = 표준 → 전부 SKIP
//   #9 K-water 코드테이블·가공지수 7건 = 표준 → 전부 PICK
//   #10 경기도 광역 행정 13건          = 적극 → 전부 PICK
//   #11 농촌진흥청 6건                 = 표준 → 처리시설업체·자원화·통합자료 3건 PICK, 나머지 SKIP
//   #12 국립환경과학원 가장자리 8건    = 보수 → 매립계·토지계 2건 PICK, 나머지 SKIP
//   #13 부산광역시 가장자리 5건        = 적극 → 전부 PICK
//   #14 K-water MAYBE 4건 잔여         = 보수 → 전부 SKIP
//
// 묶음 외 MAYBE 자동 절충:
//   swagger 있음 → PICK
//   swagger 없음 → SKIP

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../water-core-judged.json', import.meta.url));
const OUT_JSON = fileURLToPath(new URL('../water-core-final.json', import.meta.url));
const OUT_MD = fileURLToPath(new URL('../water-core-final.md', import.meta.url));

const data = JSON.parse(await readFile(SRC, 'utf-8'));

// ───── 묶음별 결정 매핑 ─────

const DECISIONS = {
  // #4 김해시도시개발공사 22건 → SKIP
  KIMHAE_TO_SKIP: [
    '15096412','15096416','15096420','15096427','15096444','15096452','15096460','15096469',
    '15096481','15096487','15096492','15096493','15096494','15096496','15096497','15096500',
    '15096501','15096502','15096503','15096505','15096506','15096507',
  ],
  // #5 국립해양조사원 MAYBE → SKIP
  NORI_MAYBE_TO_SKIP: [
    '15038992','15099707','15142269','15142501','15142502','15142506','15142519',
    '15155516','15155994','15156002','15156005','15156011','15156013','15156015','15156017',
  ],
  // #6 기상청 7건 → PICK
  KMA_TO_PICK: [
    '15139436','15056924','15057084','15057166','15057260','15059060','15139433',
  ],
  // #7 행안부 자원환경 9건 → PICK
  MOIS_ENVIRO_TO_PICK: [
    '15154964','15154979','15154989','15154891','15154900','15154940',
    '15154914','15154930','15155019',
  ],
  // #8 행안부 통계연보 12건 → SKIP
  MOIS_STATS_TO_SKIP: [
    '15107181','15107262','15107263','15107297','15107562','15107564',
    '15107237','15107240','15107269','15107270','15107273','15107274',
  ],
  // #9 K-water 코드·가공지수 7건 → PICK
  KWATER_AUX_TO_PICK: [
    '15058500','15099105','15098662','15099026','15099104','15114508','15133195',
  ],
  // #10 경기도 광역 행정 13건 → PICK
  GG_ADMIN_TO_PICK: [
    '15058415','15058543','15059322','15057602','15058808','15059003',
    '15056758','15056933','15056625','15058140','15058162','15058528','15059478',
  ],
  // #11 농촌진흥청 3건 PICK / 3건 SKIP
  RDA_TO_PICK: ['15041703','15041772','15064109'],  // 처리시설·자원화·통합자료
  RDA_TO_SKIP: ['15157409','15086484','15101389'],  // 과학영농·자가진단·농가활용
  // #12 국립환경과학원 2건 PICK / 6건 SKIP
  NIER_AUX_TO_PICK: ['15058301','15059460'],  // 매립계·토지계
  NIER_AUX_TO_SKIP: ['15000997','15056550','15058230','15142630','15142999','15142633'],
  // #13 부산광역시 가장자리 5건 → PICK
  BUSAN_AUX_TO_PICK: ['15004513','3076459','15034080','15034081','15088941'],
  // #14 K-water MAYBE 4건 잔여 → SKIP
  KWATER_AUX_TO_SKIP: ['15073133','15073656','15073878','15096964'],
};

const allPickIds = new Set([
  ...DECISIONS.KMA_TO_PICK,
  ...DECISIONS.MOIS_ENVIRO_TO_PICK,
  ...DECISIONS.KWATER_AUX_TO_PICK,
  ...DECISIONS.GG_ADMIN_TO_PICK,
  ...DECISIONS.RDA_TO_PICK,
  ...DECISIONS.NIER_AUX_TO_PICK,
  ...DECISIONS.BUSAN_AUX_TO_PICK,
]);

const allSkipIds = new Set([
  ...DECISIONS.KIMHAE_TO_SKIP,
  ...DECISIONS.NORI_MAYBE_TO_SKIP,
  ...DECISIONS.MOIS_STATS_TO_SKIP,
  ...DECISIONS.RDA_TO_SKIP,
  ...DECISIONS.NIER_AUX_TO_SKIP,
  ...DECISIONS.KWATER_AUX_TO_SKIP,
]);

// ───── 적용 ─────

let pickToPick = 0, pickToSkip = 0;
let maybeToPick = 0, maybeToSkip = 0, maybeAutoPickBySwagger = 0, maybeAutoSkipNoSwagger = 0;
let skipKept = 0;

const finalItems = data.items.map(it => {
  let final = it.judgment;
  let decision_source = 'llm';

  if (it.judgment === 'PICK') {
    pickToPick++;
    final = 'PICK';
  } else if (it.judgment === 'MAYBE') {
    if (allPickIds.has(it.id)) {
      final = 'PICK';
      decision_source = 'user-bundle-PICK';
      maybeToPick++;
    } else if (allSkipIds.has(it.id)) {
      final = 'SKIP';
      decision_source = 'user-bundle-SKIP';
      maybeToSkip++;
    } else {
      // 묶음 외 MAYBE → swagger 보유 여부로 자동
      if (it.has_swagger) {
        final = 'PICK';
        decision_source = 'auto-swagger-PICK';
        maybeAutoPickBySwagger++;
      } else {
        final = 'SKIP';
        decision_source = 'auto-no-swagger-SKIP';
        maybeAutoSkipNoSwagger++;
      }
    }
  } else {
    // 모든 SKIP*
    final = 'SKIP';
    skipKept++;
  }

  return { ...it, final_judgment: final, decision_source };
});

const finalPicks = finalItems.filter(x => x.final_judgment === 'PICK');
const finalSkips = finalItems.filter(x => x.final_judgment === 'SKIP');

// PICK 중 swagger 보유
const pickSwagger = finalPicks.filter(x => x.has_swagger);
const pickNoSwagger = finalPicks.filter(x => !x.has_swagger);

// 기관별 PICK 분포
const orgMap = new Map();
for (const it of finalPicks) {
  const k = it.org_nm || '(미상)';
  if (!orgMap.has(k)) orgMap.set(k, []);
  orgMap.get(k).push(it);
}
const orgRanked = [...orgMap.entries()].sort((a, b) => b[1].length - a[1].length);

await writeFile(OUT_JSON, JSON.stringify({
  generated_at: new Date().toISOString(),
  decisions: DECISIONS,
  source_total: finalItems.length,
  transitions: {
    pick_to_pick: pickToPick,
    pick_to_skip: pickToSkip,
    maybe_to_pick_by_user_bundle: maybeToPick,
    maybe_to_skip_by_user_bundle: maybeToSkip,
    maybe_auto_pick_by_swagger: maybeAutoPickBySwagger,
    maybe_auto_skip_no_swagger: maybeAutoSkipNoSwagger,
    skip_kept: skipKept,
  },
  final_pick_count: finalPicks.length,
  final_pick_swagger_count: pickSwagger.length,
  final_pick_no_swagger_count: pickNoSwagger.length,
  final_skip_count: finalSkips.length,
  items: finalItems,
}, null, 2), 'utf-8');

// .md
const md = [];
md.push(`# 물 시설 MCP — 최종 PICK 확정 (${new Date().toISOString().slice(0,10)})`);
md.push(``);
md.push(`## 결정 요약`);
md.push(``);
md.push(`| 단계 | 건수 |`);
md.push(`|---|---:|`);
md.push(`| 원본 LLM PICK 그대로 | ${pickToPick} |`);
md.push(`| MAYBE → PICK (사용자 묶음 결정) | ${maybeToPick} |`);
md.push(`| MAYBE → PICK (자동, swagger 있음) | ${maybeAutoPickBySwagger} |`);
md.push(`| MAYBE → SKIP (사용자 묶음 결정) | ${maybeToSkip} |`);
md.push(`| MAYBE → SKIP (자동, swagger 없음) | ${maybeAutoSkipNoSwagger} |`);
md.push(`| 원본 SKIP 유지 | ${skipKept} |`);
md.push(``);
md.push(`**최종 PICK: ${finalPicks.length}건** (swagger 보유 ${pickSwagger.length} / 미보유 ${pickNoSwagger.length})`);
md.push(`**최종 SKIP: ${finalSkips.length}건**`);
md.push(``);

md.push(`## 사용자 묶음 결정`);
md.push(``);
md.push(`| # | 묶음 | 결정 | 적용 결과 |`);
md.push(`|---|---|---|---|`);
md.push(`| #4 | 김해시도시개발공사 22건 | 보수 (SKIP) | ${DECISIONS.KIMHAE_TO_SKIP.length}건 SKIP |`);
md.push(`| #5 | 국립해양조사원 MAYBE | 보수 (SKIP) | ${DECISIONS.NORI_MAYBE_TO_SKIP.length}건 SKIP |`);
md.push(`| #6 | 기상청 7건 | 표준 (PICK) | ${DECISIONS.KMA_TO_PICK.length}건 PICK |`);
md.push(`| #7 | 행안부 자원환경 9건 | 보수 (PICK) | ${DECISIONS.MOIS_ENVIRO_TO_PICK.length}건 PICK |`);
md.push(`| #8 | 행안부 통계연보 | 표준 (SKIP) | ${DECISIONS.MOIS_STATS_TO_SKIP.length}건 SKIP |`);
md.push(`| #9 | K-water 코드·가공지수 | 표준 (PICK) | ${DECISIONS.KWATER_AUX_TO_PICK.length}건 PICK |`);
md.push(`| #10 | 경기도 광역 행정 13건 | 적극 (PICK) | ${DECISIONS.GG_ADMIN_TO_PICK.length}건 PICK |`);
md.push(`| #11 | 농촌진흥청 6건 | 표준 (3 PICK) | ${DECISIONS.RDA_TO_PICK.length} PICK + ${DECISIONS.RDA_TO_SKIP.length} SKIP |`);
md.push(`| #12 | 국립환경과학원 가장자리 8건 | 보수 (2 PICK) | ${DECISIONS.NIER_AUX_TO_PICK.length} PICK + ${DECISIONS.NIER_AUX_TO_SKIP.length} SKIP |`);
md.push(`| #13 | 부산광역시 가장자리 5건 | 적극 (PICK) | ${DECISIONS.BUSAN_AUX_TO_PICK.length}건 PICK |`);
md.push(`| #14 | K-water MAYBE 4건 잔여 | 보수 (SKIP) | ${DECISIONS.KWATER_AUX_TO_SKIP.length}건 SKIP |`);
md.push(``);

md.push(`## 최종 PICK 기관별 분포`);
md.push(``);
md.push(`| 기관 | 건수 | swagger 보유 |`);
md.push(`|---|---:|---:|`);
for (const [org, items] of orgRanked) {
  const sw = items.filter(x => x.has_swagger).length;
  md.push(`| ${org} | ${items.length} | ${sw} |`);
}
md.push(``);

md.push(`## 최종 PICK ${finalPicks.length}건 — swagger 보유 ${pickSwagger.length}건 (⑤ 단계 1차 수집 대상)`);
md.push(``);
md.push(`| id | 제목 | 기관 | view | 매칭키워드 |`);
md.push(`|---|---|---|---:|---|`);
for (const it of pickSwagger.sort((a, b) => (b.view_cnt || 0) - (a.view_cnt || 0))) {
  const kw = (it.matched_keywords || []).slice(0, 5).join(', ');
  md.push(`| ${it.id} | ${it.title} | ${it.org_nm} | ${(it.view_cnt||0).toLocaleString()} | ${kw} |`);
}
md.push(``);
md.push(`## 최종 PICK 중 swagger 없는 ${pickNoSwagger.length}건 (⑤ 단계 활용가이드 수동 처리 대상)`);
md.push(``);
md.push(`| id | 제목 | 기관 | view |`);
md.push(`|---|---|---|---:|`);
for (const it of pickNoSwagger.sort((a, b) => (b.view_cnt || 0) - (a.view_cnt || 0))) {
  md.push(`| ${it.id} | ${it.title} | ${it.org_nm} | ${(it.view_cnt||0).toLocaleString()} |`);
}

await writeFile(OUT_MD, md.join('\n'), 'utf-8');

console.log('=== 최종 PICK 확정 ===');
console.log(`최종 PICK ${finalPicks.length}건 (swagger 보유 ${pickSwagger.length} / 미보유 ${pickNoSwagger.length})`);
console.log(`최종 SKIP ${finalSkips.length}건`);
console.log();
console.log('전이 통계:');
console.log(`  원본 PICK 유지         : ${pickToPick}`);
console.log(`  MAYBE→PICK (사용자묶음): ${maybeToPick}`);
console.log(`  MAYBE→PICK (자동 swagger): ${maybeAutoPickBySwagger}`);
console.log(`  MAYBE→SKIP (사용자묶음): ${maybeToSkip}`);
console.log(`  MAYBE→SKIP (자동 noswagger): ${maybeAutoSkipNoSwagger}`);
console.log(`  원본 SKIP 유지         : ${skipKept}`);
console.log();
console.log('PICK Top 10 기관:');
for (const [org, items] of orgRanked.slice(0, 10)) {
  const sw = items.filter(x => x.has_swagger).length;
  console.log(`  ${org}: ${items.length}건 (swagger ${sw})`);
}
console.log();
console.log('saved:');
console.log(`  ${OUT_JSON}`);
console.log(`  ${OUT_MD}`);
