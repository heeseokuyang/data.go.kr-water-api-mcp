# PICK 297건 명세 자동 수집 결과 (2026-05-13)

## swagger 보유 (81건)
- 완료: 81/81
- 저장: `_workspace/swagger/<id>.json`

## swagger 미보유 (216건)
- 페이지 HTML 다운로드: 216/216
- 저장: `_workspace/page-html/<id>.html` + `_workspace/page-meta/<id>.json`

### 자동 분류 결과
| 타입 | 건수 | 의미 |
|---|---:|---|
| A_RICH | 120 | 요청변수표·출력결과표 모두 있음 → 자동 파싱 가능 |
| B_EXTERNAL | 27 | 외부 사이트로 점프 안내 |
| C_ENDPOINT_ONLY | 0 | endpoint만 있고 명세표 없음 (활용가이드 PDF 필요) |
| D_OPAQUE | 69 | endpoint·외부링크·표 모두 없음 (수동 분석) |

### 외부 점프 사이트별
| 사이트 | 건수 |
|---|---:|
| 재난안전데이터(safetydata) | 23 |
| 국가수자원관리시스템(WAMIS) | 4 |
| 한강홍수통제소(HRFCO) | 1 |

### A_RICH 항목 — 자동 파싱 후보

| id | 제목 | endpoint |
|---|---|---|
| 15013114 | 전국상수도수질검사표준데이터 | http://apis.data.go.kr/B500001/qltWtrSvc/MonPurification |
| 15100057 | 전국지하수표준이용실태정보표준데이터 | https://api.data.go.kr/openapi/tn_pubr_public_un_wa_info_api |
| 15017324 | 전국먹는물공동시설(약수터)표준데이터 | http://apis.data.go.kr/1480523/WaterQualityService/getRadioActiveMaterList |
| 15139206 | 전국하천표준데이터 | https://api.data.go.kr/openapi/tn_pubr_public_river_info_api |
| 15139217 | 전국상하수도요금표준데이터 | https://api.data.go.kr/openapi/tn_pubr_public_water_sewage_fees_api |
| 15139218 | 전국저수지및댐표준데이터 | https://api.data.go.kr/openapi/tn_pubr_public_reservoirs_dams_api |
| 15034538 | 전국소방용수시설표준데이터 | https://api.data.go.kr/openapi/tn_pubr_public_ffus_wtrcns_api |
| 15129436 | 전국배수펌프장표준데이터 | https://api.data.go.kr/openapi/tn_pubr_public_pump_api |
| 15139221 | 전국빗물이용시설표준데이터 | https://api.data.go.kr/openapi/tn_pubr_public_rainwater_use_fclt_api |
| 15139223 | 전국폐수배출사업장표준데이터 | https://api.data.go.kr/openapi/tn_pubr_public_wastewater_emission_site_api |
| 15139225 | 전국폐수처리업체표준데이터 | https://api.data.go.kr/openapi/tn_pubr_public_wastewater_treatment_corp_api |
| 15059022 | 국립생태원_습지평가 서비스 | http://apis.data.go.kr/B553084/ecoapi/SmldevalService/wms/getSmldevalWMS |
| 15056924 | 기상청_레이더영상 조회서비스 | http://apis.data.go.kr/1360000/RadarImgInfoService/getCmpImg |
| 15057084 | 기상청_지상(방재, AWS)기상관측자료 조회서비스 | http://apis.data.go.kr/1360000/Aws1miInfoService/getAws1miList |
| 15057166 | 기상청_레이더관측자료 조회서비스 | http://apis.data.go.kr/1360000/RadarObsInfoService/getRadarRnZone |
| 15057260 | 기상청_지상기상월보 조회서비스 | http://apis.data.go.kr/1360000/SfcMtlyInfoService/getNote |
| 15059060 | 기상청_레이더자료(경량화) 조회서비스 | http://apis.data.go.kr/1360000/WthrRadarInfoService/getCompCappiQcdAll |
| 15058316 | 기후에너지환경부 국립환경과학원_환경기초시설 정보제공서비스 | http://apis.data.go.kr/1480523/EnvmntBaseFcltyService/getFcltyBassSttusInfo |
| 15048854 | 기후에너지환경부 국립환경과학원_먹는샘물 수질검사결과 정보 | http://apis.data.go.kr/1480523/Dwqualityservice/getDrinkWaterORGWATR |
| 15057129 | 기후에너지환경부 국립환경과학원_산업계 정보제공서비스 | http://apis.data.go.kr/1480523/IndryService/getIndryInfo |
| 15081073 | 기후에너지환경부 국립환경과학원_수질 DB | http://apis.data.go.kr/1480523/WaterQualityService/getRadioActiveMaterList |
| 15056633 | 기후에너지환경부 국립환경과학원_생활계 물사용량 정보제공서비스 | http://apis.data.go.kr/1480523/LvlhPpnWatUsageService/getLvlhPpnWatUsageInfo |
| 15057131 | 기후에너지환경부 국립환경과학원_하천별 통계 서비스 | http://apis.data.go.kr/1480523/RivrStatService/getRivrLvlhPpnSttusInfo |
| 15057699 | 기후에너지환경부 국립환경과학원_축산계 정보제공서비스 | http://apis.data.go.kr/1480523/StobrService/getStobrInfo |
| 15057469 | 기후에너지환경부 국립환경과학원_기타수질오염원 정보제공서비스 | http://apis.data.go.kr/1480523/OtherWatqlyPollsrcService/getOtherWatqlyPollsrcInfo |
| 15057780 | 기후에너지환경부 국립환경과학원_시도 통계 서비스 | http://apis.data.go.kr/1480523/SidoStatService/getSidoLvlhPpnSttusInfo |
| 15058048 | 기후에너지환경부 국립환경과학원_권역별 통계 서비스 | http://apis.data.go.kr/1480523/DstrctStatService/getDstrctLvlhPpnSttusInfo |
| 15058301 | 기후에너지환경부 국립환경과학원_매립계 정보제공서비스 | http://apis.data.go.kr/1480523/LanflService/getLanflInfo |
| 15058984 | 기후에너지환경부 국립환경과학원_시군구 통계 서비스 | http://apis.data.go.kr/1480523/SigunguStatService/getSigunguLvlhPpnSttusInfo |
| 15059088 | 기후에너지환경부 국립환경과학원_유역별 통계 서비스 | http://apis.data.go.kr/1480523/BasnStatService/getBasnLvlhPpnSttusInfo |
| 15059460 | 기후에너지환경부 국립환경과학원_토지계 정보제공서비스 | http://apis.data.go.kr/1480523/LandService/getLandInfo |
| 15001037 | 대구광역시_유량정보 조회 서비스 | - |
| 15001024 | 대구광역시_수질정보 조회 서비스 | - |
| 15001015 | 대구광역시_시설정보 조회 서비스 | - |
| 15060837 | 대한석탄공사_석탄광산 주변 수질데이터 | http://apis.data.go.kr/B410004/CoalWater/getCoalWaterList |
| 15064526 | 부산광역시_상수도_단수현황 | http://apis.data.go.kr/6260000/WaterSuspensionService/getWaterSuspensionInfo |
| 15057385 | 부산광역시_오늘의 수질 정보 조회 | http://apis.data.go.kr/6260000/DailyWaterQualityService/industrialWaterLivingWaterOutput |
| 15058570 | 부산광역시_우리동네 수질 정보 조회 | http://apis.data.go.kr/6260000/TownWaterQualityService/getVillageWaterQuality |
| 15004513 | 부산광역시_상수도 공사 현황 | http://apis.data.go.kr/6260000/WaterSupplyConstructionService/getWaterSupplyConstruction |
| 15040628 | 부산광역시_하천 수질(자동측정망) 정보 | http://apis.data.go.kr/6260000/RiverQualityService/getRiverQualityStation |
| 15034078 | 부산광역시_실시간 낙동강 염분 정보 | http://apis.data.go.kr/6260000/BusanNkdngSltpwInfoService/getNkdngSltpwInfo |
| 15034079 | 부산광역시_하천 수질(수질측정망) 정보 | http://apis.data.go.kr/6260000/BusanRvrwtQltyInfoService/getRvrwtQltyInfo |
| 15034083 | 부산광역시_민방위 비상 급수시설 수질 정보 | http://apis.data.go.kr/6260000/BusanEmrgnWtrngInfoService/getEmrgnWtrngInfo |
| 15058756 | 부산광역시_하수처리시설 일일수질 현황 서비스 | http://apis.data.go.kr/6260000/BusanWtrtrFcltsInfoService/getWtrtrFcltsInfo |
| 15059252 | 부산광역시_하수처리시설 월별 평균 수질현황 서비스 | http://apis.data.go.kr/6260000/BusanTblSwgqtyStusService/getTblSwgqtyStusInfo |
| 3076459 | 부산광역시_먹는물 공동시설(약수터) 수질검사 결과 정보 | http://apis.data.go.kr/6260000/DrinkableWaterQualityInfoService1/getDrinkableWaterQualityInfoAfter2015 |
| 15034074 | 부산광역시_주요 하천 수위 정보 | http://apis.data.go.kr/6260000/BusanRvrwtLevelInfoService/getRvrwtLevelInfo |
| 15034080 | 부산광역시_해수욕장 수질 정보 | http://apis.data.go.kr/6260000/BusanBeachInfoService/getBeachInfo |
| 15034081 | 부산광역시_해양환경 측정(망) 정보 | http://apis.data.go.kr/6260000/BusanMrnEnvrnInfoService/getMrnEnvrnInfo |
| 15088941 | 부산광역시_환경오염 배출시설 | http://apis.data.go.kr/6260000/BusanDrainInfoService/getDrainInfo |

### B_EXTERNAL 항목 — 외부 사이트별 처리 필요

| id | 제목 | 외부 사이트 |
|---|---|---|
| 15058026 | 경기도_정수장 현황 | 국가수자원관리시스템(WAMIS) |
| 15021448 | 기후에너지환경부 한강홍수통제소_용수관련정보 | 국가수자원관리시스템(WAMIS) |
| 15021450 | 기후에너지환경부 한강홍수통제소_수도시설 관련정보 | 국가수자원관리시스템(WAMIS) |
| 3040409 | 기후에너지환경부 한강홍수통제소_표준수문DB | 국가수자원관리시스템(WAMIS), 한강홍수통제소(HRFCO) |
| 15153199 | 행정안전부_수질통계정보 | 재난안전데이터(safetydata) |
| 15151913 | 행정안전부_농촌용수수질측정망 | 재난안전데이터(safetydata) |
| 15153082 | 행정안전부_배수펌프장현황 | 재난안전데이터(safetydata) |
| 15139653 | 행정안전부_공유플랫폼_비상급수 | 재난안전데이터(safetydata) |
| 15139672 | 행정안전부_공유플랫폼_하천정보 | 재난안전데이터(safetydata) |
| 15139714 | 행정안전부_공유플랫폼_다목적댐_관리 | 재난안전데이터(safetydata) |
| 15139723 | 행정안전부_공유플랫폼_시군저수지_저수 | 재난안전데이터(safetydata) |
| 15139740 | 행정안전부_공유플랫폼_취정수장 | 재난안전데이터(safetydata) |
| 15139754 | 행정안전부_공유플랫폼_수위측정관측소제원정보 | 재난안전데이터(safetydata) |
| 15150614 | 행정안전부_홍수통제소유량분 | 재난안전데이터(safetydata) |
| 15150667 | 행정안전부_홍수통제소 우량 10분 | 재난안전데이터(safetydata) |
| 15153328 | 행정안전부_댐제원정보 | 재난안전데이터(safetydata) |
| 15153508 | 행정안전부_홍수통제소수위10분 | 재난안전데이터(safetydata) |
| 15139772 | 행정안전부_공유플랫폼_하수처리시설 | 재난안전데이터(safetydata) |
| 15142103 | 행정안전부_공유플랫폼_10분저수지수위 | 재난안전데이터(safetydata) |
| 15153112 | 행정안전부_불투수면비율 | 재난안전데이터(safetydata) |
| 15153136 | 행정안전부_비상급수시설현황 | 재난안전데이터(safetydata) |
| 15153208 | 행정안전부_시간저수지수위 | 재난안전데이터(safetydata) |
| 15153263 | 행정안전부_일저수지수위 | 재난안전데이터(safetydata) |
| 15153266 | 행정안전부_저수지제원 | 재난안전데이터(safetydata) |
| 15153386 | 행정안전부_시설물안전관리현황_댐 | 재난안전데이터(safetydata) |
| 15153390 | 행정안전부_시설물안전관리현황_상하수도 | 재난안전데이터(safetydata) |
| 15153404 | 행정안전부_시설물안전관리현황_하천 | 재난안전데이터(safetydata) |