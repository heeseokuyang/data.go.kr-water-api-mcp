/**
 * 연계데이터 endpoint 후보를 직접 GET해서 응답 확인
 * 각 후보에 1회씩만 호출 (총 7회 = 한도의 0.007%)
 */
import { setTimeout as sleep } from 'node:timers/promises';

const KEY = process.env.ODCLOUD_API_KEY;
if (!KEY) { console.error('❌ ODCLOUD_API_KEY 필요'); process.exit(1); }

const BASE = 'https://api.odcloud.kr/api/15077093/v1';

// 합리적 후보 이름들 — odcloud 명명 규칙(소문자, 하이픈)을 따른다고 가정
const candidates = [
  'link-data-list',
  'linked-data-list',
  'connect-data-list',
  'connected-data-list',
  'external-data-list',
  'collected-data-list',
  'interlink-data-list',
];

for (const ep of candidates) {
  const url = new URL(`${BASE}/${ep}`);
  url.searchParams.set('page', '1');
  url.searchParams.set('perPage', '1');
  url.searchParams.set('returnType', 'JSON');

  try {
    const res = await fetch(url, {
      headers: { Authorization: `Infuser ${KEY}` },
    });
    if (res.ok) {
      const j = await res.json();
      console.log(`✅ /${ep}: HTTP ${res.status}  totalCount=${j.totalCount?.toLocaleString() ?? '?'}`);
      console.log(`   첫 응답 필드: ${j.data?.[0] ? Object.keys(j.data[0]).join(', ') : '(no data)'}`);
    } else {
      const txt = await res.text().catch(() => '');
      console.log(`❌ /${ep}: HTTP ${res.status}  ${txt.slice(0, 120)}`);
    }
  } catch (e) {
    console.log(`💥 /${ep}: ${e.message}`);
  }
  await sleep(150);
}
