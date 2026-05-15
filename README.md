# 공공데이터포털 물 시설 MCP 서버 (water-api-mcp)

공공데이터포털(data.go.kr)의 **물 시설 도메인 OpenAPI 297건**을 MCP 서버로 묶었습니다. Claude/Claude Desktop 에서 자연어로 검색·호출 가능. **활용신청 자동화** 내장.

## 도구 3개로 297건 처리

| 도구 | 역할 |
|---|---|
| `water_guide` | 카탈로그 안내 — 8대분류·기관 통계, 호출가능 데이터 개수 |
| `water_search` | 키워드·기관·분류로 데이터셋 검색. 각 항목에 `applied`(활용신청 완료 여부) 표시 |
| `water_query` | 실제 API 호출. 활용신청 안 됐으면 **자동 신청 + 재호출** |

## 카탈로그 구성 (297건)

| 구분 | 건수 | 비고 |
|---|---:|---|
| 호출 가능 (명세 풍부) | **230** | swagger 81 + HTML 파싱 120 + 외부(GIMS 3 + safetydata 23 + safemap 3) |
| 메타만 (v2 보강 대상) | 67 | 외부 포털 활용가이드 PDF 필요 |

### 기관별 Top 10
한국수자원공사 63 / 경기도 38 / 행정안전부 37 / 국립환경과학원 17 / 부산광역시 15 / STANDARD 11 / 해양환경공단 11 / 충청북도 8 / 국토교통부 7 / 기상청 7

## 빠른 시작

### 1. 의존성 설치 (1회)
```bash
cd <프로젝트 경로>
npm install
npx playwright install chromium      # 자동 로그인·활용신청 창용 (~180MB, 1회 필수)
```

> ⚠️ **Chromium 설치 필수**: 활용신청이 필요한 데이터를 처음 호출할 때 **자동으로 로그인 창**이 뜹니다. Chromium 미설치 시 호출 자체는 가능하지만 자동 로그인 동작 안 함.

### 2. 인증키 설정
`.env.example` 복사해서 `.env` 만든 후 본인 키 입력:
```env
DATA_GO_KR_API_KEY=본인 공공데이터포털 일반 OpenAPI 인증키 (Decoded 형태)
```
공공데이터포털 → 마이페이지 → 인증키 발급.

### 3. 로그인 — 자동 또는 수동

**자동 (권장)**: 첫 `water_query` 호출 시 활용신청이 필요한 데이터면 **자동으로 Chromium 로그인 창**이 뜹니다. 거기서 직접 입력 후 자동 진행.

**수동**: 사용 전 미리 로그인하려면:
```bash
npm run login
```

세션은 `.cache/session.json` 에 저장되며 약 1시간 유효. 만료 후엔 다음 호출 시 자동으로 로그인 창이 다시 뜸 (또는 `npm run login` 재실행).

### 4. Claude Desktop 등록
`%APPDATA%\Claude\claude_desktop_config.json` 의 `mcpServers` 에 추가:
```json
"water-api-mcp": {
  "command": "node",
  "args": [
    "--env-file=D:/Users/KEI/Desktop/공공데이터-api-mcp/.env",
    "D:/Users/KEI/Desktop/공공데이터-api-mcp/src/server.mjs"
  ]
}
```
Claude Desktop 완전 종료 후 재시작.

## 사용 흐름 (사용자 체감)

```
사용자: "낙동강 수질 데이터 알려줘"
  ↓
water_search → 후보 3건 표시 (각 항목 applied=true/false 표시)
  ↓
사용자: "1번 보여줘"
  ↓
water_query:
  1) 활용신청 됐는가? 응 → 바로 호출
  2) 안 됐으면 → 자동 활용신청 + 10초 × 6회 폴링 + 호출 재시도
  3) 적용 지연이면 "5~10분 후 다시 시도" 친절 안내
  ↓
응답 (LLM이 해석해서 자연어로)
```

### 검색-선택-호출 흐름은 코드로 강제됨

**LLM이 사용자 확인 없이 임의로 데이터셋을 골라 한 번에 호출하는 것을 방지**하기 위해 다음을 코드에 내장:

- 세 도구의 `description`에 워크플로 명시 (LLM이 도구 선택 시 항상 노출)
- `water_search` 응답에 `next_step` 필드 자동 주입 — "이 결과를 표로 사용자에게 보여주고 선택 대기" 지시
- `water_query` 응답이 metadata-only / 미신청 / 실패시 항상 `apply_url` + `manual_apply_steps` 포함

즉 다른 사용자가 이 MCP를 다른 LLM 클라이언트(Cursor·Cline·OpenAI·Gemini 등)에서 써도 동일한 흐름이 자연스럽게 일어남. 메모리·CLAUDE.md 없이도 작동.



## 명령어

```bash
npm start                                   # MCP 서버 실행 (Claude Desktop이 자동 호출)
npm run doctor                              # 환경 진단 (Node·키·브라우저 채널·세션·캐시)
npm run login                               # 로그인 1회 (Playwright)
npm run session:check                       # 세션 유효성 확인
npm run apply -- 15099103                   # 특정 데이터 수동 자동 신청 (테스트용)
npm run test:catalog                        # 카탈로그 로더 자체 테스트
```

> 💡 처음 설치 후 또는 자동 신청이 실패할 때 **`npm run doctor`** 먼저 실행. 시스템 Edge / Chrome / 번들 Chromium 중 어느 채널이 작동하는지 즉시 확인되고, 만약 chromium만 막혀도 자동으로 Edge·Chrome으로 폴백되어 자동 신청이 동작합니다.

## 자동 신청 실패 시 fallback

자동 신청이 어떤 이유(백신 차단, Playwright 미설치, 세션 만료 등)로든 실패하면 응답에 항상 다음이 포함됩니다:

```json
{
  "apply_url": "https://www.data.go.kr/data/15034083/openapi.do",
  "manual_apply_steps": [
    "1) apply_url 클릭 → 데이터셋 페이지 오픈",
    "2) 우측 '활용신청' 버튼 클릭",
    "3) 활용목적 입력 + 라이센스 동의 체크",
    "4) '신청' 버튼 → 자동 승인",
    "5) 1~5분 후 다시 water_query 호출하면 데이터 옴"
  ]
}
```

즉 자동화가 막혀도 사용자가 30초 안에 수동으로 신청 가능. 자동 신청은 편의 기능, 수동 fallback이 항상 보장됨.

## 디렉토리 구조

```
공공데이터-api-mcp/
├── .env                                # 인증키 (.gitignore)
├── .env.example                        # 인증키 템플릿
├── .cache/                             # 로그인 세션 + applied 캐시 (.gitignore)
├── package.json
├── src/
│   ├── server.mjs                      # MCP 서버 entry (stdio)
│   ├── tools.mjs                       # 도구 3개
│   ├── catalog.mjs                     # v1-catalog 로더 + 검색
│   ├── http-client.mjs                 # 포털별 인증키 분기 + 호출
│   ├── auth-session.mjs                # Playwright 로그인 + 쿠키 캐시
│   ├── auto-apply.mjs                  # 자동 활용신청 (form POST)
│   ├── applied-cache.mjs               # 신청 완료 ID 캐시
│   ├── browser-launcher.mjs            # Edge → Chrome → Chromium 폴백 launcher
│   └── doctor.mjs                      # 환경 진단 (npm run doctor)
└── _workspace/                         # 카탈로그 + 명세 데이터
    ├── v1-catalog.json                 # 297건 인덱스
    ├── swagger/<id>.json               # 81건
    ├── parsed-spec/<id>.json           # 120건
    └── external-spec/<id>.json         # 32 + 메타 67
```

## 자동 활용신청 — 면책 조항

본 MCP의 자동 활용신청 기능은 **사용자 본인 계정에서 본인이 직접 필요한 데이터를 신청**할 때 사용을 가정합니다. 공공데이터포털 정책상:
- 본인 계정 본인 데이터 신청 = 일반적으로 허용
- 자동화에 대한 명시적 허락은 없으므로 사용자 책임
- 분당 1~2건 분산이 안전 (당사 코드도 호출 사이에 자연 지연 포함)

자동화 사용을 원치 않으면 `water_query` 호출 시 `auto_apply: false` 옵션으로 비활성화 가능. 그 경우 호출 결과에 활용신청 페이지 URL이 반환됩니다.

## 알려진 한계

1. **활용신청 적용 지연** — 자동 신청 직후 바로 호출 시 403 가능. **water_query가 2단계 폴링 자동 수행**: ① 10초 간격 6회 (0~60초, 빠른 케이스 60% 캐치) → ② 60초 간격 4회 (60~300초, 추가 30% 캐치). 총 5분 안에 적용되면 자동 데이터 반환, 그 이상 걸리면 응답에 "5~10분 후 재시도" 안내 (드물게 30분~수시간 케이스 존재).
2. **세션 만료** — 30분~수 시간 무활동 시 만료. 다음 자동 신청 호출 시 자동으로 로그인 창이 다시 뜸.
3. **외부점프 67건** — 호출 명세 없음. `water_query` 시 `metadata_only` 응답. 카탈로그 표시만 가능.
4. **응답 형식 다양** — JSON/XML/HTML. 일부는 `raw=true` 옵션 필요.
5. **CAPTCHA** — 로그인 자체는 보안문자 때문에 100% 자동화 불가. 사용자가 첫 호출 시 1회 ID/PW + 캡차 입력 후 세션은 약 1시간 자동 유지.

## 로드맵

### v1.1 (현재) — 배포 견고성
- 시스템 Edge → Chrome → 번들 Chromium 자동 폴백 (백신/샌드박스 회피)
- 모든 실패 응답에 `apply_url` + 수동 신청 단계 안내
- `npm run doctor` 진단 명령
- 2단계 폴링: 10초 간격 6회 (60초) + 60초 간격 4회 (240초) = 총 5분 자동 재호출

### v1.0 — 초기 출시
- 도구 3개 (water_guide / search / query), 297건 카탈로그
- 자동 활용신청 통합 (Playwright fn_save)

### v2 (예정)
- 외부점프 67건 활용가이드 PDF 통합
- 사용 패턴 분석 → 인기 데이터 전용 도구 (E 패턴)
- 자동 갱신 (1년 만료 전)
- 결과 캐싱 (정적 데이터)

## 개발 메모

- 모든 카탈로그 수집·분석 스크립트는 `_workspace/scripts/` 에 보존
- Node 22+ 필요 (`--env-file`)
- Playwright = 자동 활용신청용 1개 의존성
- MCP SDK = 표준 stdio 서버
- 분석 스크립트는 의존성 0 원칙 유지 (순수 fetch)
