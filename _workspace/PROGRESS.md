# 공공데이터포털 물 시설 MCP — 진행 상황

마지막 업데이트: 2026-05-14 (**v1 MCP 서버 구현 완료**)

## 작업 목표

공공데이터포털(data.go.kr) 의 "물 관련 시설" 도메인 OpenAPI들을 MCP 서버로 래핑.
사용자(KEI연구원)가 이전에 같은 패턴으로 국회(assembly-api-mcp) 및 지방재정 MCP 제작.

## 작업 폴더 (현재 위치)

`D:\Users\KEI\Desktop\공공데이터-api-mcp`

## 환경

- `.env`에 5개 키 (ODCLOUD_API_KEY + DATA_GO_KR_API_KEY + 외부 3개 키 placeholder)
- Node.js 24.14 (`--env-file` 내장 지원)
- 분석 스크립트 = 의존성 0 (.mjs 순수 자바스크립트), MCP 서버 = `@modelcontextprotocol/sdk` 1개
- 분석 명령: `node --env-file=.env _workspace/scripts/<name>.mjs`
- MCP 서버 실행: `npm start` 또는 `node --env-file=.env src/server.mjs`

## 5단계 로드맵 — **전체 완료**

| 단계 | 상태 |
|---|---|
| ① 사전 조사 — 카탈로그 수집 (4종, 111,282건) | ✅ 완료 |
| ② 키워드 1차 분류 → LLM 직접 판독 → 사용자 선별 | ✅ 완료 (PICK 297건 확정) |
| ③ 명세 자동 수집 (swagger 81 + HTML 파싱 120 + 외부 32 + 메타 67) | ✅ 완료 |
| ④ MCP 도구 설계 (D 패턴 — guide/search/query 3개) | ✅ 완료 |
| ⑤ MCP 서버 구현 + 카탈로그 통합 + README | ✅ 완료 |

## v1 MCP — 산출물

- `src/server.mjs` — MCP stdio 서버 entry
- `src/tools.mjs` — 3개 도구 핸들러
- `src/catalog.mjs` — 297건 카탈로그 로더 + 검색
- `src/http-client.mjs` — 포털별 인증키 분기 호출
- `_workspace/v1-catalog.json` — 297건 통합 인덱스
- `_workspace/swagger/` (81) + `parsed-spec/` (120) + `external-spec/` (96) — 명세 데이터
- `README.md` — 사용법 + Claude Desktop 등록 안내

## v2 로드맵 (운영 후 진화)

1. 운영 로그 수집 (1~3주) → 자주 호출되는 dataset_id Top 10~20 식별
2. 인기 데이터셋은 **전용 도구**로 격상 (E 패턴) — 기존 3개 도구는 fallback
3. 외부점프 67건 보강 — 사용자가 활용가이드 PDF 받는 대로 통합

## 사용 중인 카탈로그 API

- 데이터셋 ID: **15077093** (공공데이터활용지원센터_목록조회서비스)
- Base URL: `https://api.odcloud.kr/api/15077093/v1`
- 인증: `Authorization: Infuser <ODCLOUD_API_KEY>` 헤더 (쿼리 `serviceKey=` 도 가능)
- 응답: JSON
- 일 호출 한도: 100,000

## 엔드포인트 4개

| 경로 | 의미 |
|---|---|
| `/dataset` | 파일+API+일부 표준 통합 (대부분 여기서 받음) |
| `/file-data-list` | 파일 데이터만 |
| `/open-data-list` | OpenAPI만 (응답에 `end_point_url` 포함 — ③단계 핵심) |
| `/standard-data-list` | 표준데이터셋만 |

## 수집 완료

| 파일 | 내용 | 건수 |
|---|---|---:|
| `_workspace/datago-catalog-all.json` | `/dataset` 전체 | 95,898 |
| `_workspace/datago-catalog-standard.json` | `/standard-data-list` 전체 | 12,631 |
| `_workspace/datago-catalog-linked.json` | 연계데이터 전체 (HTML 스크레이핑) | 3,781 |
| `_workspace/water-catalog-filtered.json` | 위 첫 파일에서 38 키워드 매칭 | 5,419 |
| `_workspace/water-catalog-summary.md` | 분포 요약 | — |
| `_workspace/datago-catalog-linked-filtered.json` | 연계에서 38 키워드 매칭 (잡음제거) | 16 |
| `_workspace/datago-catalog-linked-summary.md` | 연계데이터 분포 요약 | — |

> ⚠️ **filtered는 95,898 기반만**. standard(12,631)는 아직 필터링 안 합쳤음. ② 단계에서 합쳐서 재필터링 필요.

## 연계데이터 3,781건 — 확인 완료 (2026-05-13)

### 수집 방법
- odcloud API에 `/link-data-list` 류 엔드포인트 없음
- data.go.kr 검색 페이지 자체가 **SSR** (별도 JSON API 없음)
- `?dType=LINKED&perPage=5000&currentPage=1` 한 번 fetch 로 18.7MB HTML 받아 정규식 파싱 → `_workspace/datago-catalog-linked.json` 저장 (8.3초)
- 스크립트: `_workspace/scripts/fetch-linked-catalog.mjs`, 분석: `analyze-linked.mjs`

### 결론: **연계데이터는 MCP 대상 아님 (패스)**
1. **소스타입 99.9%가 "One-윈도우"** = 외부 빅데이터 플랫폼(KADX·연안빅데이터·헬스케어 등)이 메타만 등록. 데이터 접근은 외부 "바로가기" 점프 + 회원가입 + ZIP 다운로드
2. 표준 API 인터페이스 없음 → MCP 도구로 래핑 불가
3. 38 키워드 매칭(잡음 결합어 제거 후): **16건**, 그 중 진짜 우리 도메인 **4건**뿐 (모두 연안빅데이터플랫폼 발 해양/연안)
4. 우리 8개 대분류(수도/하수도/하천/지하수/수자원/물재이용/수질오염방지/농업생산기반)와 결이 다름
5. 헬스케어/문화/공간융합/산림/스마트팜 등 빅데이터 플랫폼이 거의 전부

→ MCP에서 "데이터 카탈로그 검색" 도구를 만들 때 등록유형 필터에 LINKED 옵션은 둘 수 있음. 단 우선순위 최하.

## 1차 분포 요약 (filtered 5,419건 기준)

- 등록유형: **DATA 4,793 / OPEN API 609 / STANDARD 17**
- MCP화 가능 후보: ~626건 (OPEN API + STANDARD)
- Top 5 기관: 한국수자원공사(410), 서울특별시(240), 한강홍수통제소(172), 행정안전부(117), 경기도(114)
- Top 3 분류: 환경기상(2,637), 국토관리(609), 공공행정(459)
- 키워드 매칭 0건: **없음** (모든 38 키워드 hit). 가장 적게: 다기능보(8), 중수도(7), 해수담수화(3)

## 전체 카운트 (검증)

```
파일 :  83,551 (우리)  vs  83,148 (웹 UI)  → +403  ✅
오픈API: 12,048 (우리)  vs  12,007 (웹 UI)  → +41   ✅ 사실상 모두 받음
표준  :  12,631 (우리)  vs  12,341 (웹 UI)  → +290  ✅
연계  :       0         vs   3,781        → 미수집
합계  : 108,529          vs 111,277
```

## 38개 검색 키워드 (사용자의 8개 대분류 기반)

```
상수도, 하수도, 수도사업, 수도관, 관로,
정수장, 정수, 하수처리, 취수, 폐수, 오수,
저수지, 댐, 하천, 용수, 지하수, 수자원, 다기능보,
빗물, 우수관, 정화조, 분뇨, 펌프장, 배수지,
수질, 비점오염,
측정망, 관측소,
재이용, 중수도, 해수담수화, 가압장,
홍수, 수문, 제방,
양수장, 방조제, 농업용수
```

## 핵심 컨텍스트 (사용자 제공)

사용자가 이전에 정리한 "data.go.kr 물관리 시설 OpenAPI 카탈로그" 별도 자료 있음:
- 8개 대분류: 물재이용 / 수질오염방지 / 하수도 / 지하수 / 수자원 / 하천 / 수도 / 농업생산기반
- 39개 OpenAPI 수동 매핑 (K-water가 ~20개로 압도적)
- 이 자료의 결론은 **키워드 풀 확장 참고용**으로만 사용. 정답으로 따라가지 않고 우리 카탈로그를 광범위로 새로 잡음.

## 스크립트 위치

| 파일 | 용도 |
|---|---|
| `_workspace/scripts/fetch-water-catalog.mjs` | 1차 카탈로그 수집 (캐시 사용, FORCE_REFETCH=1로 재다운로드) |
| `_workspace/scripts/fetch-standard.mjs` | 표준데이터셋 수집 |
| `_workspace/scripts/inspect-totals.mjs` | 전체 분포 점검 |
| `_workspace/scripts/probe-link-endpoint.mjs` | 연계 엔드포인트 탐색 (결론: 없음) |
| `_workspace/scripts/fetch-linked-catalog.mjs` | 연계데이터 HTML 일괄 수집 + 파싱 (perPage=5000 단발) |
| `_workspace/scripts/analyze-linked.mjs` | 연계 38 키워드 분석 (잡음 결합어 마스킹) |

## 다음 액션 — ② 단계 (코어 데이터셋 선정)

1. **standard(12,631) + OPEN API(12,048)** 합본 만들기. 단 두 카탈로그가 ID 기준 중복될 수 있으니 ID(`public_data_pk`) 또는 데이터셋 ID 기준으로 dedup.
2. 합본에서 38 키워드 재필터링 (잡음 결합어 마스킹 적용 — `analyze-linked.mjs` 의 NOISE_CONTEXTS 재사용)
3. OPEN API 항목에 한해 `swagger_json_url`/`end_point_url` 존재 여부 확인 → 실제 호출 가능한 후보만 추려냄
4. MCP 코어 후보 10~30개 선정 (8개 대분류 균형 + 제공기관 분산 + 수자원공사 비중 조정)
5. ③ 단계: 추려진 코어의 swagger JSON 으로 파라미터/응답 스펙 수집

## 진행 원칙 (사용자 합의 사항)

- **다 모으고 그중 골라내기** — 미리 좁히지 않음
- 채팅에 인증키 절대 노출 안 함 (.env 파일에만)
- 코드는 .mjs 순수 JS (의존성 0)
- 사용자 카탈로그 39개는 검증용이지 정답 아님
