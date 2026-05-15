// 외부점프 잔여 61건 자동 메타 저장
// PICK 297 - (swagger 81 + parsed 120 + external 35 처리됨) = 61
// 각 항목의 외부 포털 식별 + 메타만 저장

import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SW = fileURLToPath(new URL('../swagger/', import.meta.url));
const PARSED = fileURLToPath(new URL('../parsed-spec/', import.meta.url));
const EXT = fileURLToPath(new URL('../external-spec/', import.meta.url));
const HTML = fileURLToPath(new URL('../page-html/', import.meta.url));

const FINAL = JSON.parse(await readFile(fileURLToPath(new URL('../water-core-final.json', import.meta.url)), 'utf-8'));
const itemById = new Map(FINAL.items.map(x => [x.id, x]));

await mkdir(EXT, { recursive: true });

// 이미 처리된 ID 집합
const processedIds = new Set([
  ...(await readdir(SW)).map(f => f.replace('.json', '')),
  ...(await readdir(PARSED)).map(f => f.replace('.json', '')),
  ...(await readdir(EXT)).map(f => f.replace('.json', '')),
]);

// 외부 포털 식별 (page-html 텍스트에서)
const PORTALS = [
  { re: /data\.gg\.go\.kr/, name: '경기데이터드림', url: 'https://data.gg.go.kr' },
  { re: /vworld\.kr/, name: '국토공간정보플랫폼(VWORLD)', url: 'https://www.vworld.kr' },
  { re: /ecvam\.neins\.go\.kr/, name: '환경공간정보서비스(ECVAM)', url: 'https://ecvam.neins.go.kr' },
  { re: /gims\.go\.kr/, name: '국가지하수정보센터(GIMS)', url: 'https://www.gims.go.kr' },
  { re: /nongsaro\.go\.kr/, name: '농사로', url: 'https://www.nongsaro.go.kr' },
  { re: /safemap\.go\.kr/, name: '생활안전지도(SafeMap)', url: 'https://www.safemap.go.kr' },
  { re: /foodsafetykorea\.go\.kr/, name: '식품안전나라', url: 'https://www.foodsafetykorea.go.kr' },
  { re: /apihub\.kma\.go\.kr/, name: '기상청 API허브', url: 'https://apihub.kma.go.kr' },
  { re: /data\.mafra\.go\.kr/, name: '농림축산식품데이터', url: 'https://data.mafra.go.kr' },
  { re: /safetydata\.go\.kr/, name: '재난안전데이터공유플랫폼', url: 'https://www.safetydata.go.kr' },
  { re: /hrfco\.go\.kr/, name: '한강홍수통제소', url: 'http://www.hrfco.go.kr' },
  { re: /wamis\.go\.kr/, name: '국가수자원관리종합정보시스템(WAMIS)', url: 'http://www.wamis.go.kr' },
  { re: /water\.nier\.go\.kr/, name: '국립환경과학원 물환경정보', url: 'https://water.nier.go.kr' },
  { re: /jeju\.go\.kr/, name: '제주특별자치도', url: 'https://www.jeju.go.kr' },
  { re: /chungnam\.go\.kr/, name: '충청남도', url: 'https://www.chungnam.go.kr' },
  { re: /\.gm\.go\.kr/, name: '경기도 광명시', url: 'https://www.gm.go.kr' },
];

let saved = 0;
const portalCount = {};

for (const it of FINAL.items) {
  if (it.final_judgment !== 'PICK') continue;
  if (processedIds.has(it.id)) continue;

  // page-html에서 외부 포털 식별
  let portal = { name: '(미식별)', url: null };
  try {
    const html = await readFile(HTML + it.id + '.html', 'utf-8');
    for (const p of PORTALS) {
      if (p.re.test(html)) { portal = p; break; }
    }
  } catch {}

  const spec = {
    id: it.id,
    title: it.title,
    org_nm: it.org_nm,
    source: 'meta-only',
    completion_status: 'metadata-only',
    note: `외부 포털(${portal.name}) 점프형. 명세는 외부 사이트 활용가이드 필요 — v2 보강 대상.`,
    external_portal: portal.url,
    external_portal_name: portal.name,
    data_go_kr_page: `https://www.data.go.kr/data/${it.id}/openapi.do`,
    description: (it.description || '').slice(0, 300),
    matched_keywords: it.matched_keywords || [],
    list_type: it.list_type,
    category_nm: it.category_nm,
    view_cnt: it.view_cnt,
    endpoint: null,
    operations: [{
      name: it.title,
      parameters: [],
      response: [],
      pending: '외부 포털 활용가이드에서 추출 필요 — v2 보강',
    }],
  };
  await writeFile(EXT + it.id + '.json', JSON.stringify(spec, null, 2), 'utf-8');
  saved++;
  portalCount[portal.name] = (portalCount[portal.name] || 0) + 1;
}

console.log(`잔여 메타 저장 완료: ${saved}건`);
console.log('포털별 분포:');
for (const [name, cnt] of Object.entries(portalCount).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${cnt.toString().padStart(3)}건  ${name}`);
}
