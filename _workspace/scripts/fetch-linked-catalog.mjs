// 공공데이터포털 "연계데이터" 카탈로그 일괄 수집
// - 내부 JSON API가 없어 SSR HTML 응답을 단일 요청으로 받아 파싱한다.
// - perPage=5000 한 번이면 3,781건 전체가 한 응답에 담긴다 (≈18.7MB).
// 출력: _workspace/datago-catalog-linked.json

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../datago-catalog-linked.json', import.meta.url));
const URL_BASE = 'https://www.data.go.kr/tcs/dss/selectDataSetList.do';

const PER_PAGE = 5000;     // 한 번에 다 받음
const TIMEOUT_MS = 60_000;

const PARAMS = new URLSearchParams({
  dType: 'LINKED',
  keyword: '',
  perPage: String(PER_PAGE),
  currentPage: '1',
});

function stripTags(s) {
  return s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').trim();
}

function collapseWs(s) {
  return s.replace(/\s+/g, ' ').trim();
}

function pickGroup(re, src, group = 1) {
  const m = src.match(re);
  return m ? m[group] : null;
}

function parseItem(li) {
  const id = pickGroup(/href="\/data\/(\d+)\/linkedData\.do"/, li);
  const title = collapseWs(stripTags(pickGroup(/<span class="linked-title title">([\s\S]*?)<\/span>/, li) || ''));
  const desc = collapseWs(stripTags(pickGroup(/<dd class="ellipsis publicDataDesc">([\s\S]*?)<\/dd>/, li) || ''));

  const tags = [];
  for (const m of li.matchAll(/<span class="labelset[^"]*">([\s\S]*?)<\/span>/g)) {
    tags.push(collapseWs(stripTags(m[1])));
  }

  // info-data 의 <p><span class="tit">키</span><span class="data">값</span></p>
  const meta = {};
  for (const m of li.matchAll(/<span class="tit">([\s\S]*?)<\/span>[\s\S]*?<span class="data">([\s\S]*?)<\/span>/g)) {
    const k = collapseWs(stripTags(m[1]));
    const v = collapseWs(stripTags(m[2]));
    if (k) meta[k] = v;
  }

  return {
    id,
    title,
    description: desc,
    classification: tags[0] || null,
    provider_platform: tags[1] || null,
    source_type: tags[2] || null,           // 예: One-윈도우, 빅데이터플랫폼 등
    meta,                                    // 제공기관(플랫폼), 수정일, 조회수, 키워드 ...
    detail_url: id ? `https://www.data.go.kr/data/${id}/linkedData.do` : null,
  };
}

function extractListItems(html) {
  // <div class="result-list"> ~ </div> 영역에서 li 추출
  const listStart = html.indexOf('id="linkedDataList"');
  if (listStart < 0) return [];
  // 그 뒤의 <ul>...</ul> 추출
  const ulStart = html.indexOf('<ul>', listStart);
  const ulEnd = html.indexOf('</ul>', ulStart);
  if (ulStart < 0 || ulEnd < 0) return [];
  const ul = html.slice(ulStart, ulEnd);

  // li 들 — 단순화: <li>로 시작하고 다음 <li> 직전 또는 </ul> 직전까지
  const items = [];
  const liRe = /<li[\s>][\s\S]*?(?=<li[\s>]|$)/g;
  for (const m of ul.matchAll(liRe)) {
    const li = m[0];
    if (!/linkedData\.do/.test(li)) continue;
    items.push(parseItem(li));
  }
  return items;
}

async function fetchWithTimeout(url, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, {
      signal: ctl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/148.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
      },
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}

async function main() {
  const url = `${URL_BASE}?${PARAMS.toString()}`;
  console.log(`GET ${url}`);
  const t0 = Date.now();
  const html = await fetchWithTimeout(url, TIMEOUT_MS);
  console.log(`  → ${html.length.toLocaleString()} bytes in ${(Date.now() - t0)}ms`);

  const totalMatch = html.match(/연계데이터\(<span[^>]*>([\d,]+)<\/span>건\)/);
  const declaredTotal = totalMatch ? Number(totalMatch[1].replace(/,/g, '')) : null;

  const items = extractListItems(html);
  console.log(`  parsed: ${items.length} items (declared total: ${declaredTotal})`);

  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify({
    fetched_at: new Date().toISOString(),
    source: url,
    declared_total: declaredTotal,
    parsed_count: items.length,
    items,
  }, null, 2), 'utf-8');
  console.log(`saved → ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
