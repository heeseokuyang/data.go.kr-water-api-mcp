import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const META = fileURLToPath(new URL('../page-meta/', import.meta.url));
const FINAL = JSON.parse(await readFile(fileURLToPath(new URL('../water-core-final.json', import.meta.url)), 'utf-8'));
const titleById = new Map(FINAL.items.map(x => [x.id, { title: x.title, org_nm: x.org_nm, page_url: x.page_url }]));

// page-html에서 외부 도메인 식별까지 통합
async function findExternal(id) {
  const html = await readFile(fileURLToPath(new URL(`../page-html/${id}.html`, import.meta.url)), 'utf-8');
  const urls = html.match(/https?:\/\/[\w\-\.]+\.(?:go\.kr|or\.kr|kr|com|net)[\w\-\/\.\?\&\=]*/g) || [];
  const filtered = urls.filter(u =>
    !u.includes('www.data.go.kr') && !u.includes('infuser.odcloud') && !u.includes('analytics') &&
    !u.includes('googletagmanager') && !u.includes('kakao') && !u.includes('schema.org') &&
    !u.includes('facebook') && !u.includes('twitter') && !u.includes('naver.com') && !u.includes('youtube') &&
    !u.includes('cloudflare') && !u.includes('odf.or.kr') && !u.includes('mois.go.kr')
  );
  const domains = new Set();
  for (const u of filtered) {
    const m = u.match(/^https?:\/\/([\w\-\.]+)/);
    if (m) domains.add(m[1]);
  }
  return [...domains];
}

// 모든 page-meta 읽어서 외부점프형 분류
const externalGroups = {}; // domain → [{id, title, org}]
const files = await readdir(META);
for (const f of files) {
  const m = JSON.parse(await readFile(META + f, 'utf-8'));
  const id = m.id;
  const t = titleById.get(id) || { title: m.title };
  // type B_EXTERNAL 또는 정규식 누락 D_OPAQUE 모두 점검
  if (m.type === 'B_EXTERNAL' || m.type === 'D_OPAQUE') {
    const ext = await findExternal(id);
    // 주요 포털 도메인만 분류
    const KEY_PORTALS = [
      'data.gg.go.kr', 'safetydata.go.kr', 'www.gims.go.kr', 'wamis.go.kr', 'hrfco.go.kr',
      'www.vworld.kr', 'ecvam.neins.go.kr', 'www.nongsaro.go.kr', 'www.safemap.go.kr',
      'apihub.kma.go.kr', 'data.mafra.go.kr', 'www.foodsafetykorea.go.kr', 'water.nier.go.kr',
    ];
    for (const d of ext) {
      if (KEY_PORTALS.includes(d)) {
        if (!externalGroups[d]) externalGroups[d] = [];
        externalGroups[d].push({ id, title: t.title, org: t.org_nm });
        break;
      }
    }
  }
}

// 출력: 각 포털에서 1건씩 샘플 (Top 5 포털)
const ranked = Object.entries(externalGroups).sort((a, b) => b[1].length - a[1].length);
console.log('=== 외부 포털 점프 96건 분포 + 샘플 ===\n');
for (const [domain, items] of ranked.slice(0, 8)) {
  console.log(`■ ${domain} — ${items.length}건`);
  for (const it of items.slice(0, 3)) {
    console.log(`   [${it.id}] ${it.title} (${it.org})`);
  }
  console.log();
}
