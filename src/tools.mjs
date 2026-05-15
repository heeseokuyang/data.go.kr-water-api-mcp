// MCP 도구 3개 — water_guide / water_search / water_query
// 각 도구는 (input) → { content: [...] } 형태 반환 (MCP 표준)

import { loadCatalog, getEntry, loadSpec, searchEntries, listCategories, listOrganizations } from './catalog.mjs';
import { callDataset, extractParamsSchema } from './http-client.mjs';
import { isApplied, markApplied, unmarkApplied } from './applied-cache.mjs';
import { autoApply } from './auto-apply.mjs';
import { loadSession, interactiveLogin } from './auth-session.mjs';

// MCP 응답 헬퍼 — text 콘텐츠 1개로 감싸기
function textResp(obj) {
  const text = typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2);
  return { content: [{ type: 'text', text }] };
}
function errorResp(msg, extra) {
  return { content: [{ type: 'text', text: JSON.stringify({ error: msg, ...(extra || {}) }, null, 2) }], isError: true };
}

// ───── water_guide ─────
// 카탈로그 안내 + 분류·기관 통계
export const waterGuideSchema = {
  name: 'water_guide',
  description: [
    '공공데이터포털 물 시설 도메인 카탈로그(297건)의 안내 + 사용법.',
    '',
    '🔑 권장 사용 흐름 (이 순서를 반드시 지킬 것):',
    '  1) 사용자가 "OO 데이터 알려줘"라고 요청 → water_search 로 후보 데이터셋 목록 조회',
    '  2) 검색 결과를 표 형태로 사용자에게 제시 (ID, 제목, 출처, applied 상태)',
    '  3) 사용자가 그중 원하는 것을 선택할 때까지 대기',
    '  4) 선택받은 것만 water_query 로 호출',
    '',
    '❌ 절대 하지 말 것: 검색 결과를 사용자에게 보여주지 않고 LLM이 임의 선택하여 한 번에 water_query 호출. 사용자가 어떤 데이터로 답을 받았는지 모르게 됨.',
  ].join('\n'),
  inputSchema: {
    type: 'object',
    properties: {
      category: {
        type: 'string',
        description: '특정 분류명(예: "환경기상", "국토관리", "재난안전", "농축수산"). 비우면 전체 통계 반환.',
      },
      org: {
        type: 'string',
        description: '특정 기관명(예: "한국수자원공사", "행정안전부"). 비우면 무관.',
      },
      limit: {
        type: 'number',
        description: '특정 분류·기관 지정 시 반환할 데이터 수 (기본 20, 최대 100)',
        default: 20,
      },
    },
  },
};

export async function waterGuide({ category, org, limit = 20 } = {}) {
  const cat = await loadCatalog();
  if (!category && !org) {
    const categories = await listCategories();
    const orgs = await listOrganizations(15);
    return textResp({
      summary: {
        total: cat.stats.total,
        callable: cat.stats.callable,
        meta_only: cat.stats.meta_only,
        sources: cat.stats.by_source,
      },
      categories,
      top_organizations: orgs,
      recommended_flow: [
        '① water_search → 후보 데이터셋 표로 사용자에게 제시',
        '② 사용자 선택 대기',
        '③ 선택된 것만 water_query 호출',
      ],
      anti_pattern: 'LLM이 검색 결과를 사용자에게 안 보여주고 임의 선택하여 한 번에 water_query를 호출하는 흐름은 금지. 사용자 검증 없이 답을 만들면 어떤 데이터로 결론이 나왔는지 알 수 없게 됨.',
      usage: {
        water_search: '키워드/기관/분류로 후보 데이터셋 검색 (반드시 첫 단계).',
        water_query: '사용자가 선택한 dataset_id에 한해 호출.',
        note: 'callable=false 인 데이터는 v2 보강 대상 (외부 사이트 활용가이드 필요). 메타만 노출됨.',
      },
    });
  }
  // 특정 분류 또는 기관 상세
  const result = await searchEntries({ category, org, limit, callable: undefined });
  return textResp({
    filter: { category, org },
    ...result,
    note: '각 항목의 상세 명세는 water_search 후 water_query 호출 또는 별도 spec 조회를 사용.',
  });
}

// ───── water_search ─────
export const waterSearchSchema = {
  name: 'water_search',
  description: [
    '297건 물 시설 카탈로그에서 키워드·기관·분류로 데이터셋 검색.',
    '',
    '⚠️ 이 도구는 "발견" 단계 — 후속 워크플로:',
    '  1) 검색 결과(items)를 사용자에게 표 형태로 제시 (ID, 제목, 출처, applied 상태)',
    '  2) 사용자가 어떤 데이터셋을 호출할지 선택하기를 기다림',
    '  3) 선택받은 것만 water_query 로 호출',
    '',
    '검색 결과만 받고 곧바로 water_query 를 호출하면 안 됨 (사용자가 어떤 데이터로 답이 나왔는지 모름). 후보가 1건뿐이라도 짧게 확인 후 진행.',
    '',
    '응답 필드:',
    '  items: 각 항목 { id, title, org_nm, source, callable, applied, ... }',
    '  next_step: LLM이 다음에 무엇을 해야 하는지 명시 (코드가 자동 삽입)',
    '  guide: 활용신청 안 된 데이터 안내',
  ].join('\n'),
  inputSchema: {
    type: 'object',
    properties: {
      keyword: { type: 'string', description: '검색 키워드 (제목·설명·매칭키워드 부분 일치). 예: "낙동강", "지하수", "다목적댐"' },
      category: { type: 'string', description: '분류 필터 (예: "환경기상")' },
      org: { type: 'string', description: '기관 필터 (예: "한국수자원공사")' },
      callable_only: { type: 'boolean', description: 'true면 호출 가능한 데이터만 반환', default: false },
      limit: { type: 'number', description: '결과 개수 (기본 20, 최대 100)', default: 20 },
      offset: { type: 'number', description: '페이지 오프셋 (기본 0)', default: 0 },
      include_schema: { type: 'boolean', description: 'true면 각 항목의 파라미터 schema 함께 반환(응답 크기 ↑). water_query 호출 직전 권장.', default: false },
    },
  },
};

export async function waterSearch({ keyword, category, org, callable_only, limit = 20, offset = 0, include_schema = false } = {}) {
  const result = await searchEntries({
    keyword, category, org,
    callable: callable_only ? true : undefined,
    limit, offset,
  });
  // 활용신청 완료 상태 추가
  result.items = await Promise.all(result.items.map(async (it) => {
    const applied = await isApplied(it.id);
    return { ...it, applied };
  }));
  if (include_schema) {
    const itemsWithSchema = await Promise.all(result.items.map(async (it) => {
      if (!it.callable) return it;
      const sp = await loadSpec(it.id);
      const schema = sp?.spec ? extractParamsSchema(sp.spec) : null;
      return { ...it, params_schema: schema };
    }));
    result.items = itemsWithSchema;
  }
  // 사용자 가이드 메모
  const notApplied = result.items.filter(it => it.callable && !it.applied);
  const guide = notApplied.length > 0
    ? `${notApplied.length}건은 활용신청이 필요합니다. water_query 호출 시 자동 신청됩니다 (사용자 로그인 세션 필요 — \`npm run login\` 1회).`
    : null;

  // LLM에게 다음 단계 강제 — 검색 결과를 사용자에게 보여주고 선택받기 전까지 water_query 호출 금지
  const next_step = result.items.length === 0
    ? '검색 결과 0건. 키워드를 바꿔 다시 water_search 호출하거나 사용자에게 키워드 재확인 요청.'
    : [
        '⚠️ 다음 단계 필수 준수:',
        `① 위 ${result.items.length}건의 items 를 표로 정리해 사용자에게 제시 (ID, 제목, 출처, applied 상태 포함)`,
        '② "이 중 어느 것을 보시겠어요?" 라고 사용자에게 물어보고 선택을 기다림',
        '③ 사용자가 선택한 dataset_id 만 water_query 로 호출',
        '',
        '❌ 사용자 응답 없이 임의 선택하여 water_query 호출 금지. 사용자가 어떤 데이터로 결론이 나왔는지 모르게 됨.',
      ].join('\n');

  return textResp({ ...result, guide, next_step });
}

// ───── water_query ─────
export const waterQuerySchema = {
  name: 'water_query',
  description: [
    '특정 데이터셋에 실제 API 호출.',
    '',
    '🚦 호출 조건 — 다음 중 하나 충족 시에만 호출:',
    '  a) 사용자가 dataset_id를 직접 지정 (예: "15089952 호출")',
    '  b) 사용자가 water_search 결과 표에서 명시적으로 선택',
    '  c) 사용자가 "전부", "다", "all" 등 의도가 명확한 일괄 호출 지시',
    '',
    '❌ 직접 호출 금지 케이스: 사용자가 "OO 데이터 알려줘"라고만 했을 때 LLM이 추측으로 dataset_id를 골라 한 번에 호출. 이 경우 먼저 water_search로 후보를 사용자에게 제시할 것.',
    '',
    'params 는 해당 데이터의 schema에 맞게 채움 (water_search include_schema=true 로 조회 가능). 응답은 JSON/XML/text. 활용신청 안 된 데이터는 자동 신청 트리거됨.',
  ].join('\n'),
  inputSchema: {
    type: 'object',
    properties: {
      dataset_id: { type: 'string', description: '데이터셋 ID (예: "15099103")' },
      params: { type: 'object', description: '요청 파라미터 (각 데이터셋 schema 에 맞춤). serviceKey 는 자동 추가됨.', default: {} },
      response_format: { type: 'string', enum: ['json', 'xml'], description: '응답 형식 (기본 json)', default: 'json' },
      raw: { type: 'boolean', description: 'true 면 응답 원본 텍스트 그대로, false 면 파싱된 JSON 반환', default: false },
    },
    required: ['dataset_id'],
  },
};

export async function waterQuery({ dataset_id, params = {}, response_format = 'json', raw = false, auto_apply = true } = {}) {
  if (!dataset_id) return errorResp('dataset_id is required');
  const entry = await getEntry(dataset_id);
  if (!entry) return errorResp('dataset_not_found', { dataset_id });
  if (!entry.callable) {
    return errorResp('metadata_only', {
      dataset_id, title: entry.title, source: entry.source,
      hint: '이 데이터셋은 외부 포털 활용가이드 신청이 필요합니다. v2 보강 대상.',
    });
  }
  const sp = await loadSpec(dataset_id);
  if (!sp || sp.error) return errorResp('spec_load_failed', sp);

  // 1차 호출
  let result = await callDataset({
    entry, spec: sp.spec, params,
    options: { returnType: response_format.toUpperCase() },
  });

  // 권한 거부 (활용신청 안 됐을 가능성) → 자동 신청 + 재시도
  // 401/403 외에도 500(서버 — 일부 API는 권한 없으면 500 응답) 포함
  const looksLikeAuthError = !result.ok && [401, 403, 500].includes(result.status);
  const alreadyApplied = await isApplied(dataset_id);
  const PAGE_URL = `https://www.data.go.kr/data/${dataset_id}/openapi.do`;
  const manualSteps = [
    `1) ${PAGE_URL} 클릭 → 데이터셋 페이지 오픈`,
    '2) 우측 "활용신청" 버튼 클릭',
    '3) 활용목적 입력 + 라이센스 동의 체크',
    '4) "신청" 버튼 → 자동 승인',
    '5) 1~5분 후 (가끔 30분~수시간) 다시 water_query 호출하면 데이터 옴',
  ];

  if (looksLikeAuthError && auto_apply && !alreadyApplied) {
    let session = await loadSession();
    // 세션 없거나 만료 → 자동 로그인 창 띄움 (사용자 컴퓨터의 Chromium)
    if (!session || session.expired) {
      console.error(`[water_query] 활용신청이 필요한 데이터입니다. 로그인 창을 띄웁니다...`);
      try {
        session = await interactiveLogin();
      } catch (e) {
        const isPlaywrightMissing = /Executable doesn't exist|playwright/i.test(e.message) || e.code === 'PLAYWRIGHT_NOT_INSTALLED';
        return errorResp(isPlaywrightMissing ? 'playwright_not_installed' : 'login_failed', {
          dataset_id, title: entry.title,
          error: e.message,
          apply_url: PAGE_URL,
          manual_apply_steps: manualSteps,
          hint: isPlaywrightMissing
            ? '`npm install` + `npx playwright install chromium` 실행 후 다시 시도. 또는 위 apply_url에서 직접 신청.'
            : '자동 로그인이 막혔습니다. 위 apply_url에서 직접 신청하거나 `npm run login` 수동 실행하세요.',
        });
      }
    }
    // 자동 신청 시도
    const applyRes = await autoApply(dataset_id);
    if (!applyRes.ok) {
      return errorResp('auto_apply_failed', {
        dataset_id, title: entry.title,
        apply_result: applyRes,
        apply_url: PAGE_URL,
        manual_apply_steps: manualSteps,
        hint: '자동 활용신청 실패. 위 apply_url에서 직접 신청하시면 됩니다 (30초 내).',
      });
    }
    await markApplied(dataset_id, { auto: true });

    // 캐시 적용 폴링 — 2단계 (총 ~5분)
    //   Phase 1: 10초 간격 6회 (0~60초)  → 빠른 적용 60% 케이스 잡음
    //   Phase 2: 60초 간격 4회 (60~300초) → 추가 30% 케이스 잡음 → 누적 90%
    //   그 후도 안 되면 → 5~10분 후 재시도 안내
    const POLL_PHASES = [
      { interval_ms: 10_000, count: 6 },   // Phase 1
      { interval_ms: 60_000, count: 4 },   // Phase 2
    ];
    let pollAttempts = 0;
    let totalWaitMs = 0;
    let aborted = false;
    outer: for (const phase of POLL_PHASES) {
      for (let i = 0; i < phase.count; i++) {
        await new Promise(f => setTimeout(f, phase.interval_ms));
        pollAttempts++;
        totalWaitMs += phase.interval_ms;
        result = await callDataset({
          entry, spec: sp.spec, params,
          options: { returnType: response_format.toUpperCase() },
        });
        if (result.ok) break outer;                                // 성공 → 탈출
        if (![401, 403, 500].includes(result.status)) {            // 권한 외 에러는 폴링 무의미
          aborted = true;
          break outer;
        }
      }
    }

    if (!result.ok && [401, 403, 500].includes(result.status) && !aborted) {
      // 5분 폴링 후에도 미적용 — 캐시는 유지 (다음에 재시도).
      const totalSec = Math.round(totalWaitMs / 1000);
      return textResp({
        dataset_id, title: entry.title,
        ok: false, status: result.status,
        applied: true,
        poll_attempts: pollAttempts,
        total_wait_seconds: totalSec,
        apply_url: PAGE_URL,
        message: `활용신청 자동 완료 ✅. ${pollAttempts}회 폴링 (총 ${totalSec}초 = ${Math.round(totalSec/60)}분) 후에도 시스템 적용 대기 중. 보통 이 시점이면 적용이 거의 됐을 가능성 큽니다. 같은 water_query 호출을 1~10분 뒤에 다시 시도해주세요.`,
        next_steps: [
          '같은 호출을 5~10분 뒤에 재시도 (적용 완료됐을 가능성 큼)',
          '계속 403이면 apply_url에서 신청 상태 [승인] 확인',
        ],
      });
    }

    // 폴링 중 성공 — 응답에 메타 표시
    if (result.ok && pollAttempts > 0) {
      result._polled = { attempts: pollAttempts, wait_seconds: Math.round(totalWaitMs / 1000) };
    }
  }

  if (!result.ok) {
    const isAuthError = [401, 403].includes(result.status);
    if (isAuthError && alreadyApplied) {
      // 활용신청은 완료됐으나 시스템 적용 지연
      return textResp({
        dataset_id, title: entry.title,
        ok: false, status: result.status,
        applied: true,
        apply_url: PAGE_URL,
        message: '활용신청 완료된 데이터인데 시스템 적용 지연 (보통 1~5분, 길게는 30분~수시간). 잠시 후 같은 호출을 다시 시도해주세요.',
        next_steps: [
          '5~10분 후 같은 water_query 호출 재시도',
          '오래 안 풀리면 apply_url에서 신청 상태 확인 ([승인] 표시되어 있어야 함)',
        ],
      });
    }
    return errorResp('api_call_failed', { ...result, apply_url: PAGE_URL });
  }

  // raw=true 또는 파싱 안 된 응답이면 text 그대로
  if (raw || !result.parsed) {
    return textResp({
      dataset_id, title: entry.title,
      ok: result.ok, status: result.status, content_type: result.content_type,
      bytes: result.bytes,
      text_preview: result.text.slice(0, 4000),
      truncated: result.bytes > 4000,
      ...(result._polled ? { polled: result._polled } : {}),
    });
  }

  return textResp({
    dataset_id, title: entry.title,
    ok: result.ok, status: result.status,
    data: result.parsed,
    ...(result._polled ? { polled: result._polled } : {}),
  });
}

export const TOOLS = [
  { schema: waterGuideSchema, handler: waterGuide },
  { schema: waterSearchSchema, handler: waterSearch },
  { schema: waterQuerySchema, handler: waterQuery },
];
