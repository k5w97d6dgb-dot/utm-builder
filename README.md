# UTM 링크 빌더 (UTM Link Builder)

광고·블로그·뉴스레터·QR 코드 캠페인 주소를 만드는 **무료 UTM 링크 빌더**입니다.
모든 처리는 브라우저 안에서만 이루어지고, 입력한 주소는 서버로 전송되지 않습니다. 회원가입·설치·광고 없음.

- 라이브: https://k5w97d6dgb-dot.github.io/utm-builder/
- 제작자: 디지털 꿀팁 연구소 (Digital Tips Lab)

## 기능

### 1. UTM 링크 만들기
- 기본 URL 입력: `http://`·`https://` 형식과 도메인을 검증하고, 포트·IP·`localhost`도 받습니다.
- **기존 쿼리 파라미터와 `#fragment` 보존**: 기존 쿼리는 순서와 인코딩을 그대로 두고 UTM만 뒤에 덧붙입니다. 같은 이름의 UTM이 이미 있으면 새 값으로 바꾸고, 비워 둔 UTM은 건드리지 않습니다.
- UTM 5종 입력: `utm_source` · `utm_medium` · `utm_campaign` · `utm_term` · `utm_content`
- **채널 프리셋 8종**: 인스타그램(`instagram`/`social`), 네이버 블로그(`naver_blog`/`blog`), 카카오톡(`kakaotalk`/`social`), 유튜브(`youtube`/`video`), 뉴스레터(`newsletter`/`email`), QR 코드(`qr`/`offline`), 페이스북(`facebook`/`social`), 문자(`sms`/`sms`)
- 입력하는 즉시 링크가 갱신되고, 원클릭 복사·목록 추가·새 창 열기를 지원합니다.

### 2. UTM 분석 (파서)
- 이미 만든 UTM 주소를 붙여넣으면 **기본 URL / UTM 파라미터 / 일반 쿼리**로 분해합니다.
- 값은 디코딩해서 보여 주고, 주소에 들어간 원문(퍼센트 인코딩)도 함께 표시합니다.
- `utm_id` 같은 추가 `utm_` 파라미터와 `#fragment`도 따로 표시합니다.
- **이 값으로 수정하기**: 일반 쿼리를 유지한 기본 URL과 UTM 값을 만들기 화면으로 옮겨 다시 생성합니다.

### 3. 캠페인 목록
- 여러 링크를 쌓아 두고 개별 복사·삭제, 전체 복사
- `.txt` 저장: 한 줄에 링크 하나 + source·medium·campaign 요약
- `.csv` 저장: `번호, utm_source, utm_medium, utm_campaign, utm_term, utm_content, URL` 열, 엑셀 호환 UTF-8 BOM + CRLF
- 목록은 브라우저 메모리에만 있고 새로 고치면 사라집니다(기기에 저장하지 않음).

## 인코딩 규칙

| 입력 | 처리 |
| --- | --- |
| 공백 | `%20`으로 인코딩. GA4 보고서에서 `spring sale`과 `spring-sale`은 다른 값이므로 하이픈(`-`)·언더바(`_`) 권장 |
| 대소문자 | **구분됨**. `Instagram`과 `instagram`은 다른 소스로 집계 → 소문자 통일 권장 |
| 한글 | UTF-8 퍼센트 인코딩(`가` → `%EA%B0%80`). 일부 도구가 값을 바꿀 수 있어 영문 소문자 권장 |
| `#` 뒤 | 서버로 전달되지 않음. UTM은 `?` 쿼리 구간에만 넣고, 해시는 맨 끝에 그대로 붙임 |
| `&`·`=`·`#` | 값 안에서는 `%26`·`%3D`·`%23`으로 인코딩 |

안내 문구는 화면의 **경고 목록**(대문자·한글·연속 공백·필수 값 누락·2,000자 초과·중복 파라미터)으로도 표시됩니다.

## 계산·검증 기준

- URL 파서는 `scheme://authority + path + ?query + #fragment`를 직접 분해합니다(브라우저 `URL` API에 의존하지 않아 단위 테스트가 가능).
- 지원 스킴: `http`·`https`만. `ftp://` 등은 오류로 안내합니다.
- 도메인: 점(`.`)이 있는 호스트, IPv4, `[IPv6]`, `localhost`. 포트는 1~65535만 허용.
- 공백이 있는 주소는 오류로 안내합니다(자동 치환하지 않음).
- UTM 값이 하나도 없으면 링크를 만들지 않고 안내합니다.

## 개인정보·보안

- 서버 전송·`fetch`·외부 CDN·외부 스크립트·`localStorage` **0건**
- 입력값은 DOM 안에서만 쓰이고 어디에도 저장·전송되지 않습니다.
- 페이지를 연 뒤 인터넷을 끊어도 링크 만들기·파서·목록·저장이 동작합니다.
- 만든 링크의 **새 창에서 열기**를 누를 때만 해당 주소로 이동합니다.

## 파일

| 파일 | 설명 |
| --- | --- |
| `index.html` | 화면·사용법·FAQ·구조화 데이터(`WebApplication`) |
| `style.css` | 라이트/다크 자동(`prefers-color-scheme`) 반응형 스타일 |
| `app.js` | `UtmCore`(순수 로직) + 화면 바인딩 |
| `robots.txt` | 전체 허용 + sitemap 위치 |
| `sitemap.xml` | 페이지 1건 |
| `og-image.png` | 공유 미리보기 1200×630 |
| `README.md` | 이 문서 |

## 구조화 데이터

- `WebApplication` JSON-LD만 넣었습니다.
- **`FAQPage` JSON-LD는 넣지 않았습니다**(Google이 FAQ 리치 결과 지원을 종료한 기준에 맞춤). 화면의 FAQ는 사용자 안내용으로만 유지합니다.

## 개발 메모

- `app.js`의 `UtmCore`는 DOM 없이 QuickJS로 단위 테스트합니다.
- 화면 동작은 `index.html`의 요소 목록으로 가짜 DOM을 만들어 검사합니다.
- 배포 전 정적 검사: 태그 균형, JS가 참조하는 id 존재, 외부 CDN·`fetch`·`localStorage` 0건, 개인정보 문자열 0건, 도구 카드 9개·허브/블로그 링크, OG 이미지 규격.
