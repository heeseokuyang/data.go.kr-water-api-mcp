import { readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const META = fileURLToPath(new URL('../page-meta/', import.meta.url));
const HTML = fileURLToPath(new URL('../page-html/', import.meta.url));
const FINAL = JSON.parse(await readFile(fileURLToPath(new URL('../water-core-final.json', import.meta.url)), 'utf-8'));
const item = new Map(FINAL.items.map(x => [x.id, x]));
const OUT = fileURLToPath(new URL('../external-data-list.md', import.meta.url));

const KEY_PORTALS = [
  { name: '경기데이터드림 (data.gg.go.kr)', re: /data\.gg\.go\.kr/, url: 'https://data.gg.go.kr' },
  { name: '재난안전데이터 공유플랫폼 (safetydata)', re: /safetydata\.go\.kr/, url: 'https://www.safetydata.go.kr' },
  { name: '국토공간정보 (VWORLD)', re: /vworld\.kr/, url: 'https://www.vworld.kr' },
  { name: '환경공간정보서비스 (ECVAM)', re: /ecvam\.neins\.go\.kr/, url: 'https://ecvam.neins.go.kr' },
  { name: '국가지하수정보센터 (GIMS)', re: /gims\.go\.kr/, url: 'https://www.gims.go.kr' },
  { name: '농사로 (RDA)', re: /nongsaro\.go\.kr/, url: 'https://www.nongsaro.go.kr' },
  { name: '생활안전지도 (SafeMap)', re: /safemap\.go\.kr/, url: 'https://www.safemap.go.kr' },
  { name: '식품안전나라 (MFDS)', re: /foodsafetykorea\.go\.kr/, url: 'https://www.foodsafetykorea.go.kr' },
  { name: '기상청 API허브 (KMA Hub)', re: /apihub\.kma\.go\.kr/, url: 'https://apihub.kma.go.kr' },
  { name: '농림축산식품데이터 (MAFRA)', re: /mafra\.go\.kr/, url: 'https://data.mafra.go.kr' },
  { name: '한강홍수통제소 (HRFCO)', re: /hrfco\.go\.kr/, url: 'http://www.hrfco.go.kr' },
  { name: '국가수자원관리 (WAMIS)', re: /wamis\.go\.kr/, url: 'http://www.wamis.go.kr' },
  { name: '제주특별자치도', re: /jeju\.go\.kr/, url: 'https://www.jeju.go.kr' },
  { name: '충청남도', re: /chungnam\.go\.kr/, url: 'https://www.chungnam.go.kr' },
  { name: '경기도 광명시', re: /gm\.go\.kr/, url: 'https://www.gm.go.kr' },
  { name: '국립환경과학원 물환경 (NIER)', re: /water\.nier\.go\.kr/, url: 'https://water.nier.go.kr' },
  { name: '에어코리아', re: /airkorea\.or\.kr/, url: 'https://www.airkorea.or.kr' },
  { name: 'MyWater', re: /mywater\.kr/, url: 'https://mywater.kr' },
];

const groups = {}; // portalName → [{id, title, org, page_url}]
const unclassified = [];

const metaFiles = await readdir(META);
for (const f of metaFiles) {
  const m = JSON.parse(await readFile(META + f, 'utf-8'));
  if (m.type !== 'B_EXTERNAL' && m.type !== 'D_OPAQUE') continue;
  const id = m.id;
  const it = item.get(id) || {};

  const html = await readFile(HTML + id + '.html', 'utf-8');
  // 외부 도메인 식별
  let classified = false;
  for (const p of KEY_PORTALS) {
    if (p.re.test(html)) {
      if (!groups[p.name]) groups[p.name] = { portal_url: p.url, items: [] };
      groups[p.name].items.push({ id, title: it.title, org: it.org_nm, view: it.view_cnt });
      classified = true;
      break;
    }
  }
  if (!classified) unclassified.push({ id, title: it.title, org: it.org_nm });
}

// 정렬: 건수 내림차순
const sorted = Object.entries(groups).sort((a, b) => b[1].items.length - a[1].items.length);

const md = [];
md.push(`# 외부 포털 점프 96건 — 데이터 목록`);
md.push('');
md.push(`v1에 포함 안 된 96건의 데이터들. 외부 포털별로 그룹화.`);
md.push('');

let total = 0;
for (const [name, data] of sorted) {
  total += data.items.length;
  md.push(`## ${name} — ${data.items.length}건`);
  md.push(`포털: ${data.portal_url}`);
  md.push('');
  md.push('| id | 데이터 이름 | 제공기관 | 조회수 |');
  md.push('|---|---|---|---:|');
  for (const it of data.items.sort((a, b) => (b.view || 0) - (a.view || 0))) {
    md.push(`| ${it.id} | ${it.title} | ${it.org} | ${(it.view || 0).toLocaleString()} |`);
  }
  md.push('');
}

if (unclassified.length > 0) {
  md.push(`## (분류 안 됨) — ${unclassified.length}건`);
  md.push('');
  for (const it of unclassified) {
    md.push(`- \`${it.id}\` ${it.title} (${it.org})`);
  }
  md.push('');
}

md.push(`---`);
md.push(`총: ${total + unclassified.length}건 (분류 ${total} + 미분류 ${unclassified.length})`);

await writeFile(OUT, md.join('\n'), 'utf-8');
console.log(`saved: ${OUT}`);

// 콘솔 요약
console.log(`\n=== 그룹 분포 ===`);
for (const [name, data] of sorted) {
  console.log(`  ${data.items.length.toString().padStart(3)}건  ${name}`);
}
if (unclassified.length > 0) console.log(`  ${unclassified.length}건  (미분류)`);
