# 개인정보 보호 글쓰기 도우미 (확장 프로그램 + 로컬 mock 서버)

AWS 없이 로컬에서 끝까지 돌아가는 버전입니다. 모델 서버 자리에는 같은 응답 스키마(설계서 3.2.3)를 가진 mock 서버가 있고,
내일 모델과 난독화 코드를 받으면 아래 "내일 끼우는 방법"대로 교체하면 됩니다.

```
pii-guard/
├─ extension/        크롬에 올리는 폴더 (manifest.json이 여기 있음)
│  ├─ config.js      서버 주소 등 설정 (한 곳)
│  ├─ background/    서비스 워커, 탭 저장소(chrome.storage.session), 분석 흐름
│  ├─ sidepanel/     UI, 엔진 입구(engine), 렌더링 관리자
│  ├─ content/       공통 코어, 공용 도구(dom-tools), 하이라이트·자동 삽입(word-replace, 팀원 코드), 어댑터(base/tistory/demo)
│  ├─ save-guard/    저장 보정 (MAIN world): tinymce-guard.js (팀원 v0.6.5)
│  ├─ obfuscation/   난독화 워커(팀원 코드): render-worker.js, lib/, fonts/
├─ mock-server/      로컬 FastAPI (mock 또는 모델). POST /analyze, GET /demo, GET /health
├─ deploy/           EC2 설치 스크립트, nginx·systemd 설정, 확인 스크립트, 실행 안내서(RUNBOOK.md)
├─ manifest.dev.json 로컬 개발용 manifest (데모 페이지 권한·어댑터 포함). 쓰려면 extension/manifest.json을 이 파일로 바꾼다
└─ tests/            node(jsdom) 시험, 실제 크롬(Playwright) 시험, 서버 시험
```

## 실행

```bash
# 1) 서버
cd mock-server
pip install -r requirements.txt
uvicorn server:app --port 8000          # http://localhost:8000/health 로 확인

# 2) 확장 프로그램
chrome://extensions → 개발자 모드 → "압축해제된 확장 프로그램을 로드" → extension 폴더 선택
```

- **티스토리**: 글쓰기 화면(기본모드)에서 툴바 아이콘을 눌러 사이드 패널을 엽니다.
  분석(탐지한 단어가 본문에 칠해짐) → 항목 선택(고른 단어는 진하게) → 변환 → **본문에 넣기**(그 단어가 그 자리에서 이미지로 바뀜). 복사와 붙여넣기는 필요 없습니다. 실제 개인정보 대신 시험 문장을 쓰세요.
- **데모 페이지**(개발용): `manifest.dev.json`을 `extension/manifest.json`으로 바꾸고, 서버를 켠 뒤 `http://localhost:8000/demo` 에서 같은 방법으로 시험합니다. 배포용 manifest에는 데모 항목이 없습니다.
- 코드를 고친 뒤에는 `chrome://extensions`에서 확장을 새로고침하고, 이미 열린 탭도 새로고침해야 합니다.
- 시험: `cd tests && npm i && npm test` (jsdom 시험 + 실제 크롬 시험이라 Playwright의 Chromium이 필요), 서버 시험은 `python3 tests/server_test.py` (fastapi, httpx 필요).

## 내일 끼우는 방법

### 모델
팀원의 `detector/*.py`를 `mock-server/`에 복사했고 모델(`model/models/v4_s0`, 440MB)을 넣었습니다 (적용 완료).
- 실행: `cd mock-server && PG_ANALYZER=pipeline uvicorn server:app --port 8000` → `/health`가 `model_loaded: true`이면 모델 사용 중.
  `PG_ANALYZER`를 안 주면 mock입니다. 모델 경로는 `PG_MODEL_DIR`로 바꿀 수 있고, 모델 로딩에 실패하면 정규식만 `partial=true`로 응답합니다.
- 설치: `torch==2.8.0`, `transformers`. 모델 설정이 transformers 5.x로 저장돼 있고, requirements의 4.30.2는 Python 3.13에서 tokenizers 빌드가 실패해 최신 버전으로 시험했습니다.
- 시작 시 모델 로딩 약 3초, 메모리 약 1.5GB. 2코어 CPU에서 2,000자 약 0.9초, 10,000자 약 3.8초 (목표 1초 / 4초에 근접).

응답 스키마 체크리스트 (확장은 이 항목을 검증하고, 어긋나면 그 항목을 목록에서 뺍니다):
- `detections[].start/end` 는 **UTF-16 코드 단위** 위치, `text == 본문.slice(start, end)` 여야 함 (이모지가 섞인 글에서 어긋나기 쉬움)
- `type` 은 한글 10종, `source` 는 `regex` | `model`, `partial`·`warnings` 필드 포함
- 본문 10,000자 초과는 413
- 서버 쪽 로그에 본문·탐지 문자열을 남기지 않기 (`server.py`는 건수와 시간만 남김)

### 난독화
팀원의 `obfuscation/`(render-worker.js, lib/opentype.min.js, fonts/)를 `extension/obfuscation/`에 구조 그대로 넣었습니다 (적용 완료).
- 사이드 패널이 `../obfuscation/render-worker.js`로 일반 워커를 만듭니다 (`sidepanel/render-manager.js`). 규약은 INIT/READY/RENDER/RENDERED이고, 실패 필드가 `error`여도 관리자가 받아 줍니다.
- 본문 줄 높이(`lineHeight`)를 작성창에서 재서 넘깁니다 (`content/core.js`). 없으면 글자가 작게 그려집니다.
- 폰트나 설정을 바꾸면 OCR 차단 성능을 다시 재야 합니다 (`obfuscation/README` 4절 참고: 팀원 문서).
- 시험(`tests/worker.test.mjs`)은 실제 Chromium(Playwright)에서 워커를 돌립니다.

## AWS로 옮길 때
`deploy/RUNBOOK.md`를 따른다. 공유 계정 정책상 Route 53·ACM·도메인을 쓰지 않고, API Gateway(HTTP API) 기본 주소를 EC2 앞에 둔다.
현재 연결 상태: `extension/config.js`의 `API_BASE`와 `extension/manifest.json`의 `host_permissions`가 API Gateway 주소로 되어 있고,
manifest의 `key`로 확장 ID가 `mjndglfhelglijopcgajdodmjekagenp`로 고정된다 (개인키는 보관하지 않음. ID만 필요하다).
서버 `/etc/pii-guard.env`의 `PG_ALLOWED_ORIGIN=chrome-extension://mjndglfhelglijopcgajdodmjekagenp` 로 출처를 제한한다 (모든 사용자의 Origin이 같아 rate limit은 IP 기준으로 nginx가 건다. API Gateway가 `X-PG-Client-IP` 헤더로 전달한 값을 사용).
- 데모 페이지용 설정(localhost 권한, `demo.js` 로드)은 배포용 manifest에서 빼 두었다. 로컬 개발용 manifest는 루트의 `manifest.dev.json`에 있다 (`extension/manifest.json`을 이 파일로 바꾸면 데모 모드가 돌아온다).

## 하이라이트·자동 삽입 (v0.7, 팀원 `word-replace.js`)
설계서의 "복사 → 붙여넣기 → 보정" 흐름 대신, 탐지한 **단어만** 본문에 칠하고 고른 단어를 **그 자리에서** 이미지로 바꿉니다 (교수님 확인: 설계서를 그대로 따르지 않아도 됨).
- 분석 결과를 받으면 코어(`content/core.js`)가 항목마다 단어 자리(Range)를 만들어 두고 옅게 칠합니다 (CSS Custom Highlight, 본문 DOM은 그대로). Range는 사용자가 다른 곳을 고쳐도 브라우저가 따라 옮겨 줍니다.
- 패널에서 항목을 고르면 서비스 워커가 `HIGHLIGHT {selected}`로 알려 그 단어를 진하게 칠합니다.
- "본문에 넣기"는 패널이 변환 결과(PNG 주소와 크기)를 `INSERT`로 보내고, 코어가 Range 자리의 글자를 지운 뒤 인라인 `<img>`(alt `가려진 정보`)를 넣습니다. 자리 글자가 분석 때와 달라졌으면 넣지 않고 `changed`, 에디터가 되돌렸으면 `reverted`로 알립니다.
- 결과(성공 여부, 옆 글자와의 정렬 차이, 저장 보정 확인값)는 항목별로 서비스 워커에 남깁니다. 원문은 담기지 않습니다.
- 넣는 동안과 넣은 직후의 본문 변화는 "본문이 변경되었습니다" 알림으로 세지 않습니다. 사용자가 직접 고친 경우만 알립니다.
- 목록의 "문장 일부 보기"는 문장 번호 대신 그 단어가 든 문단에서 앞뒤 20자까지 보여 줍니다.
- 팀원 코드에서 고친 곳: `offset()`(정렬 측정)이 실패해도 넣기 결과를 막지 않도록 예외를 잡았습니다. 그 밖에는 그대로입니다.
- 제거된 것: 클립보드 복사(`clipboardWrite` 권한), 붙여넣기 감지와 보정, "이미지 내장 / 업로드 후 교체" 선택, 서버 `sentences`를 쓰는 문장 하이라이트(서버는 계속 보내지만 쓰지 않습니다).

## 저장 보정 (티스토리 발행·수정 화면 줄바꿈 방지)
팀원의 `tinymce-guard.js`(v0.6.5)로 교체했습니다 (`save-guard/tinymce-guard.js`, 설계서의 공용부·연결부 두 파일은 제거). 설계서 방식과 다른 점:
에디터가 만들어지는 순간(`AddEditor`) 연결, 저장 마지막 단계(`GetContent`)에서 이미지 복원, 저장·불러오기 직전과 클릭·키 입력마다 처리 순서 다시 걸기,
저장 요청(fetch, XMLHttpRequest)의 JSON·form·FormData 본문에서 갈라진 이미지를 설정 없이 자동으로 합침 (그래서 `saveRequest` 설정과 요청 형식 확인 절차는 없어졌습니다).
- 연결 상태는 문서의 `data-pg-hook`(`ok:에디터 수:버전` | `no-tinymce` | `no-editor`)과 `data-pg-hook-timing`(`early` | `late`)으로 확인합니다. `late`면 manifest의 `run_at: document_start`를 확인하세요.
- 확인: ① 이미지를 넣고 콘솔에서 `document.dispatchEvent(new CustomEvent('pg:check'))` 후 `document.documentElement.dataset.pgSaveCheck`가 `2/2`처럼 앞뒤가 같은지 ② 발행 후 같은 줄인지 ③ 그 글을 수정 화면으로 열어 `dataset.pgLoad`가 `2/2`처럼 같은지 ④ 수정 후 다시 발행해도 줄이 갈라지지 않는지.
- 저장 기록은 개수와 요청 경로만 이 사이트의 `localStorage` `pg-save-trace`에 남습니다 (본문은 없음).

## 화면 (요구사항 명세서 2.2 기준)
사이드 패널은 명세서의 그림을 따릅니다: 헤더, "검사 결과 / 변환 결과" 두 탭, 현재 페이지 정보와 이용 방법(분석 전),
성공 배너, "탐지 결과 (N건)" 목록(유형 색 태그, "N번째 문장", 펼치면 문장 일부), 검사 체크리스트, 하단 "선택 항목 변환하기 (N건)",
변환 결과 화면(원본 텍스트, 이미지 미리보기, 미리보기/본문에 넣기, 선택한 항목 모두 넣기, 실패 항목 다시 시도, "← 목록으로 돌아가기", "다시 검사하기").
- 화면만 바꾼 곳: `sidepanel/` 세 파일. 유형 이름은 화면에서만 바꿔 보여 줍니다 (성명→이름, 전화번호→연락처). 서버 유형 이름은 그대로입니다.
- 동작이 바뀐 곳(설계서 기준): 항목에 `sentence`(몇 번째 문장) 추가(`background/validate.js`), 지원 수준 `level: full | partial`(어댑터 → PING → `engine.support`,
  판정 못 하면 미지원), 부분 지원 안내는 세션에서 한 번만, 문장 일부는 저장하지 않고 항목을 펼칠 때 작성창에서 가져옴(`CONTEXT` 메시지, 원문 비저장 규칙 유지).
  v0.7: 복사 버튼 대신 "본문에 넣기"(각 항목과 "선택한 항목 모두"), 단어 하이라이트(위 "하이라이트·자동 삽입" 절).
- 명세서 문구가 서로 어긋난 곳은 FR 본문을 따랐습니다: 버튼 "분석", 하이라이트 노란색. 설정·닫기 아이콘은 뺐습니다(설계서에 설정 기능 없음).
- 명세서 그림에 있는 "원본 텍스트 복사 아이콘"은 넣지 않았습니다 (원문을 클립보드에 넣을 이유가 없어서).

## 설계서와 다르게 한 부분
- (v0.7) 복사·붙여넣기 보정 대신 본문에 바로 넣기, 문장 하이라이트 대신 단어 하이라이트. 교수님이 설계서를 그대로 따르지 않아도 된다고 하셨다.
- 패널에 "전체 선택/전체 해제" 추가
- 데모 페이지(`/demo`)는 개발용입니다. 배포용 manifest에는 `localhost` 항목과 `demo.js`가 없고, 개발용은 `manifest.dev.json`입니다.

## 검증한 것과 아직 안 한 것
**한 것** (tests/): 서비스 워커 분석 흐름(정상, 캐시, 중복 요청 합류, 5초 타임아웃, 413/403/429/5xx, 빈 본문, 10,000자 초과, partial, 본문 변경 거절),
서버 계약(UTF-16 위치, 413, 422에 원문 비포함), 콘텐츠 스크립트(수집, 스냅샷 검증, 본문 변경 감지, 단어 하이라이트, 자동 삽입, 바뀐 단어는 넣지 않음),
선택 항목을 본문 하이라이트에 알리는 흐름, 저장 보정(가짜 TinyMCE로 저장·불러오기·반복 저장), 워커 규약 층,
실제 크롬에서 칠하기와 넣기(`insert.test.mjs`), 사이드 패널의 선택 → 변환 → 본문에 넣기(`panel.test.mjs`).

**못 한 것** — 실제 Chrome에서 확인해야 합니다:
- 새 사이드 패널 화면을 실제 크롬 사이드 패널에서 보는 것 (가짜 크롬 API를 넣은 브라우저에서 그려지는 것까지만 확인)
- **티스토리(TinyMCE)에서 자동 삽입**: 에디터가 넣은 이미지를 되돌리지 않는지, 저장·발행 뒤 줄이 갈라지지 않는지, 실행 취소(Ctrl+Z)가 어떻게 되는지
- 부분 지원 안내와 실패·미지원 화면 (현재 어댑터는 둘 다 전체 지원이라 실제 사이트로는 못 봄)
- 새 저장 보정(v0.6.5)의 실제 티스토리 확인: 수정 화면 열기, 수정 후 재발행 (위 ③④)
- CSS Custom Highlight가 TinyMCE iframe 안에서 보이는지 (안 되면 겹침 표시 층으로 자동 대체되지만 이 경로는 실브라우저에서 못 봄)
