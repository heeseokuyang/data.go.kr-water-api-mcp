// 공공데이터포털 + 외부 포털 호출 헬퍼
// - 소스(swagger/parsed/safetydata/gims/safemap)에 따라 endpoint·인증키·페이로드 형식 분기
// - 모든 호출은 GET 또는 POST. 응답은 JSON/XML/HTML 가능 — 일단 text로 받고 호출자가 파싱

const TIMEOUT_MS = 30_000;
const UA = 'Mozilla/5.0 (compatible; water-api-mcp/0.1.0)';

// 포털별 인증키 매핑
function keyFor(source) {
  switch (source) {
    case 'swagger':
    case 'parsed-spec':
      return process.env.DATA_GO_KR_API_KEY || '';
    case 'safetydata-external':
      return process.env.SAFETYDATA_API_KEY || '';
    case 'gims-external':
      return process.env.GIMS_API_KEY || '';
    case 'safemap-external':
      return process.env.SAFEMAP_API_KEY || '';
    default:
      return '';
  }
}

// 포털별 인증키 파라미터 이름
function keyParamName(source) {
  switch (source) {
    case 'swagger':
    case 'parsed-spec':
      return 'serviceKey';      // 공공데이터포털 표준
    case 'safetydata-external':
      return 'serviceKey';      // safetydata도 동일
    case 'gims-external':
      return 'KEY';             // GIMS는 KEY 파라미터
    case 'safemap-external':
      return 'serviceKey';
    default:
      return 'serviceKey';
  }
}

async function fetchWithTimeout(url, init = {}, ms = TIMEOUT_MS) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, {
      ...init,
      signal: ctl.signal,
      headers: {
        'User-Agent': UA,
        ...(init.headers || {}),
      },
    });
    const text = await r.text();
    const contentType = r.headers.get('content-type') || '';
    let parsed = null;
    let parseError = null;
    if (/json/i.test(contentType)) {
      try { parsed = JSON.parse(text); } catch (e) { parseError = e.message; }
    }
    return {
      ok: r.ok,
      status: r.status,
      content_type: contentType,
      text,
      parsed,
      parse_error: parseError,
      bytes: text.length,
    };
  } finally {
    clearTimeout(t);
  }
}

// 메인 호출 — entry + spec + 사용자 params 받아 endpoint 조립 후 호출
export async function callDataset({ entry, spec, params = {}, options = {} }) {
  if (!entry || !entry.callable) {
    return { ok: false, error: 'not_callable', message: 'This dataset is metadata-only (v2 보강 대상).' };
  }
  const source = entry.source;
  const key = keyFor(source);
  if (!key) {
    return {
      ok: false,
      error: 'missing_api_key',
      message: `이 데이터셋은 [${source}] 인증키가 필요합니다. .env 에 해당 키를 설정하세요.`,
      hint_env_var: envVarFor(source),
    };
  }

  // endpoint 추출
  const endpoint = pickEndpoint(spec, source);
  if (!endpoint) {
    return { ok: false, error: 'no_endpoint', message: '명세에 호출 가능한 endpoint URL이 없습니다.' };
  }

  // 파라미터 + 인증키 조합
  const qs = new URLSearchParams();
  qs.set(keyParamName(source), key);
  // 응답 형식 옵션
  if (!params.returnType && !params.type) {
    qs.set('returnType', options.returnType || 'JSON');
  }
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined || v === '') continue;
    qs.set(k, String(v));
  }

  const fullUrl = endpoint.includes('?') ? `${endpoint}&${qs.toString()}` : `${endpoint}?${qs.toString()}`;
  return await fetchWithTimeout(fullUrl, { method: 'GET' });
}

function envVarFor(source) {
  switch (source) {
    case 'swagger':
    case 'parsed-spec':
      return 'DATA_GO_KR_API_KEY';
    case 'safetydata-external': return 'SAFETYDATA_API_KEY';
    case 'gims-external': return 'GIMS_API_KEY';
    case 'safemap-external': return 'SAFEMAP_API_KEY';
    default: return 'DATA_GO_KR_API_KEY';
  }
}

function pickEndpoint(spec, source, pathOverride) {
  if (!spec) return null;
  // swagger 형식 — host + basePath + 첫 path
  if (spec.host) {
    const scheme = (spec.schemes && spec.schemes[0]) || 'https';
    const base = `${scheme}://${spec.host}${spec.basePath || ''}`;
    const paths = Object.keys(spec.paths || {});
    // 사용자가 path 지정했으면 그것, 아니면 첫 path
    const path = pathOverride || paths[0] || '';
    return base + path;
  }
  // parsed/external — endpoints 배열 또는 endpoint 단일
  if (Array.isArray(spec.endpoints) && spec.endpoints.length > 0) {
    // 가장 긴 URL 우선 (완전한 path 포함된 것)
    // 단 query string 붙은 것 제거
    const candidates = spec.endpoints
      .map(u => u.split('?')[0].replace(/[\)\]]+$/, ''))
      .filter((u, i, arr) => u && arr.indexOf(u) === i);
    return candidates.sort((a, b) => b.length - a.length)[0];
  }
  if (spec.endpoint) return spec.endpoint;
  // operations[0].endpoint
  if (Array.isArray(spec.operations) && spec.operations[0]?.endpoint) return spec.operations[0].endpoint;
  return null;
}

// spec에서 파라미터 schema 추출 (LLM에게 보여줄 용도)
export function extractParamsSchema(spec) {
  if (!spec) return null;
  // swagger 형식
  if (spec.paths) {
    const ops = [];
    for (const [path, methods] of Object.entries(spec.paths)) {
      for (const [method, op] of Object.entries(methods)) {
        if (!['get', 'post'].includes(method)) continue;
        ops.push({
          path,
          method: method.toUpperCase(),
          summary: op.summary || op.operationId,
          parameters: (op.parameters || []).map(p => ({
            name: p.name,
            in: p.in,
            required: !!p.required,
            type: p.type || p.schema?.type,
            description: p.description,
            sample: p.example || p['x-example'],
          })),
        });
      }
    }
    return { format: 'swagger', operations: ops };
  }
  // parsed-spec / external
  if (Array.isArray(spec.operations)) {
    return {
      format: spec.source || 'parsed',
      operations: spec.operations.map(op => ({
        name: op.name,
        parameters: op.parameters || [],
        response_sample: op.response || [],
      })),
    };
  }
  return null;
}
