// 활용신청 완료 dataset_id 로컬 캐시
// 매번 마이페이지 조회하지 않기 위한 미니 캐시.
// 호출 시 403 받으면 cache 무시 (실제로 적용 안 됐을 수도)

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

const CACHE_DIR = fileURLToPath(new URL('../.cache/', import.meta.url));
const APPLIED_PATH = CACHE_DIR + 'applied.json';

let _memCache = null;

async function load() {
  if (_memCache) return _memCache;
  if (!existsSync(APPLIED_PATH)) {
    _memCache = { ids: {}, updated_at: Date.now() };
    return _memCache;
  }
  try {
    const raw = await readFile(APPLIED_PATH, 'utf-8');
    _memCache = JSON.parse(raw);
    if (!_memCache.ids) _memCache.ids = {};
    return _memCache;
  } catch {
    _memCache = { ids: {}, updated_at: Date.now() };
    return _memCache;
  }
}

async function persist() {
  await mkdir(CACHE_DIR, { recursive: true });
  _memCache.updated_at = Date.now();
  await writeFile(APPLIED_PATH, JSON.stringify(_memCache, null, 2), 'utf-8');
}

export async function isApplied(dataset_id) {
  const c = await load();
  return !!c.ids[String(dataset_id)];
}

export async function markApplied(dataset_id, meta = {}) {
  const c = await load();
  c.ids[String(dataset_id)] = { applied_at: Date.now(), ...meta };
  await persist();
}

export async function unmarkApplied(dataset_id) {
  const c = await load();
  delete c.ids[String(dataset_id)];
  await persist();
}

export async function listApplied() {
  const c = await load();
  return Object.keys(c.ids);
}
