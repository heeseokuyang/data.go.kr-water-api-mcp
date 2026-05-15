// v1 카탈로그 로더 — _workspace/v1-catalog.json + spec 디렉토리 통합 접근
// 297건의 메타 + 완전한 spec(swagger/parsed/external)을 단일 API로 노출.
//
// 공개 API:
//   loadCatalog()          → { stats, entries } (인덱스만, 가벼움)
//   getEntry(id)           → 인덱스 entry 1개
//   loadSpec(id)           → 완전한 spec JSON (swagger/parsed/external 자동 분기)
//   searchEntries(query)   → 키워드/기관/분류로 필터
//
// 모든 함수는 동기 캐시 사용. 첫 로드 후 메모리 보관.

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const WS = fileURLToPath(new URL('../_workspace/', import.meta.url));
const CATALOG_PATH = WS + 'v1-catalog.json';

let _cache = null;

export async function loadCatalog() {
  if (_cache) return _cache;
  const raw = await readFile(CATALOG_PATH, 'utf-8');
  _cache = JSON.parse(raw);
  return _cache;
}

export async function getEntry(id) {
  const cat = await loadCatalog();
  return cat.entries.find(e => e.id === String(id)) || null;
}

export async function loadSpec(id) {
  const entry = await getEntry(id);
  if (!entry) return null;
  if (!entry.spec_path) return { error: 'no_spec_path', entry };
  const fullPath = WS + entry.spec_path;
  try {
    const raw = await readFile(fullPath, 'utf-8');
    return { entry, spec: JSON.parse(raw) };
  } catch (e) {
    return { error: 'spec_load_failed', message: e.message, entry };
  }
}

// 검색: 가벼운 필터링 (in-memory)
// query 옵션:
//   keyword  : 제목/설명/매칭키워드에서 부분 일치 (한국어 OK)
//   category : new_category_nm 부분 일치
//   org      : org_nm 부분 일치
//   callable : true/false 호출가능 여부
//   limit    : 결과 갯수 (기본 20, 최대 100)
//   offset   : 페이지 오프셋
export async function searchEntries(query = {}) {
  const cat = await loadCatalog();
  const { keyword, category, org, callable, limit = 20, offset = 0 } = query;
  const max = Math.min(100, Math.max(1, Number(limit) || 20));
  const off = Math.max(0, Number(offset) || 0);

  const lowerKw = keyword ? String(keyword).toLowerCase() : null;
  const lowerCat = category ? String(category).toLowerCase() : null;
  const lowerOrg = org ? String(org).toLowerCase() : null;

  function matchKw(e) {
    if (!lowerKw) return true;
    const bag = [
      e.title, e.org_nm, e.category_nm,
      (e.matched_keywords || []).join(' '),
    ].join(' ').toLowerCase();
    return bag.includes(lowerKw);
  }
  function matchCat(e) {
    if (!lowerCat) return true;
    return (e.category_nm || '').toLowerCase().includes(lowerCat);
  }
  function matchOrg(e) {
    if (!lowerOrg) return true;
    return (e.org_nm || '').toLowerCase().includes(lowerOrg);
  }
  function matchCallable(e) {
    if (callable === undefined || callable === null) return true;
    return !!e.callable === !!callable;
  }

  const filtered = cat.entries.filter(e => matchKw(e) && matchCat(e) && matchOrg(e) && matchCallable(e));
  // 정렬: 호출가능 우선, view_cnt desc, id asc
  filtered.sort((a, b) => {
    if (a.callable !== b.callable) return b.callable - a.callable;
    return (b.view_cnt || 0) - (a.view_cnt || 0);
  });
  return {
    total: filtered.length,
    offset: off,
    limit: max,
    items: filtered.slice(off, off + max).map(e => ({
      id: e.id,
      title: e.title,
      org_nm: e.org_nm,
      category_nm: e.category_nm,
      list_type: e.list_type,
      matched_keywords: e.matched_keywords,
      view_cnt: e.view_cnt,
      callable: e.callable,
      source: e.source,
    })),
  };
}

// 8개 대분류 + 통계
export async function listCategories() {
  const cat = await loadCatalog();
  const map = new Map();
  for (const e of cat.entries) {
    const k = e.category_nm || '(미분류)';
    if (!map.has(k)) map.set(k, { total: 0, callable: 0 });
    const v = map.get(k);
    v.total++;
    if (e.callable) v.callable++;
  }
  return [...map.entries()].map(([name, c]) => ({ name, ...c })).sort((a, b) => b.total - a.total);
}

// 기관 분포 (Top N)
export async function listOrganizations(top = 20) {
  const cat = await loadCatalog();
  const map = new Map();
  for (const e of cat.entries) {
    const k = e.org_nm || '(미상)';
    if (!map.has(k)) map.set(k, { total: 0, callable: 0 });
    const v = map.get(k);
    v.total++;
    if (e.callable) v.callable++;
  }
  return [...map.entries()].map(([name, c]) => ({ name, ...c })).sort((a, b) => b.total - a.total).slice(0, top);
}

// 자체 테스트용
if (process.argv.includes('--self-test')) {
  const cat = await loadCatalog();
  console.log(`총 ${cat.stats.total}건 / 호출가능 ${cat.stats.callable} / 메타만 ${cat.stats.meta_only}`);
  const sample = await searchEntries({ keyword: '낙동강', limit: 5 });
  console.log(`\n키워드 "낙동강" 검색: ${sample.total}건`);
  for (const x of sample.items) console.log(`  [${x.id}] ${x.title.slice(0, 50)} (${x.source})`);
  const cats = await listCategories();
  console.log(`\n분류:`);
  for (const c of cats.slice(0, 8)) console.log(`  ${c.name}: 총 ${c.total} / 호출가능 ${c.callable}`);
}
