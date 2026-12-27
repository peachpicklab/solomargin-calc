# 솔로마진 계산기 (SoloMargin Calc) — TOP 2 정적 니치 계산기 3종

외부 빌드 도구·서버·외부 폰트 없이 GitHub Pages / Cloudflare Pages에 그대로 올릴 수 있는 순수 정적 사이트입니다.
기준일 2026-12-27 · 기획: 제미나이 `TOP 2 니치 계산기 1주차 실행 패키지` 스펙 그대로 구현.

## 1. 파일 구성

```
projects/solomargin-calc/
├── index.html                     계산기 3종 허브 (기준 수치 요약·FAQ·운영 안내)
├── digital-platform-net.html      계산기 1 · 디지털 플랫폼 실수령액 비교 (6개 경로)
├── korea-tax-threshold.html       계산기 2 · 비사업자 3.3% 원천징수·간이과세 구간 체크
├── break-even-ad-calc.html        계산기 3 · 광고비 손익분기점(BEP) 계산기
├── 404.html                       없는 페이지 안내
├── robots.txt / sitemap.xml       배포 후 {{SITE_URL}} 치환 필요
├── assets/
│   ├── css/style.css              공통 스타일 (모바일 우선 1열 → 880px 이상 2열)
│   └── js/
│       ├── data.js                검증 상수(수수료율·세율·구간) — 수치가 바뀌면 여기만 수정
│       ├── common.js              반올림·포맷·URL 쿼리 동기화·플레이스홀더 링크 숨김
│       ├── digital-platform-net.js
│       ├── korea-tax-threshold.js
│       └── break-even-ad-calc.js
├── scripts/set_site_url.py        배포 도메인 일괄 치환 스크립트
└── tests/run_tests.py             계산 수식·경계값·HTML 연결 자동 검증 (python3 + quickjs)
```

## 2. 로컬 미리보기

```bash
cd projects/solomargin-calc
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000/ 열기
```
(파일을 더블클릭해 `file://`로 열어도 계산은 되지만, 상대 경로 이동과 쿼리 복원 확인은 로컬 서버를 권장)

## 3. 배포 순서 (한 번만 하면 됨)

1. **배포 주소 먼저 정하기**
   - Cloudflare Pages: 프로젝트 이름을 `solomargin-calc`로 만들면 주소가 `https://solomargin-calc.pages.dev`
   - GitHub Pages: 저장소 이름을 `solomargin-calc`로 만들면 `https://<깃허브아이디>.github.io/solomargin-calc`
2. **주소 치환 실행** (canonical·og:url·JSON-LD·sitemap·robots가 한 번에 바뀜)
   ```bash
   python3 scripts/set_site_url.py https://solomargin-calc.pages.dev
   # 블로그·글 링크까지 넣으려면:
   #   --blog-base https://solomargin.blogspot.com --post 1=<글1 URL> --post 3=<글3 URL>
   ```
3. **업로드**
   - Cloudflare Pages(간단): 대시보드 → Workers & Pages → Create → Pages → **Upload assets** → `solomargin-calc` 폴더 통째로 업로드 → Deploy
   - GitHub Pages: 새 public 저장소에 이 폴더 내용을 올리고 Settings → Pages → Deploy from a branch → `main` / `/ (root)`
   - 저장소 루트가 아니라 하위 폴더에 두는 경우에도 링크는 모두 상대 경로라 그대로 동작합니다. 단, `{{SITE_URL}}`에는 하위 경로를 포함한 전체 주소(예: `https://id.github.io/solomargin-calc`)를 넣으세요.
4. **배포 확인**: 4개 페이지 열기, 입력값 바꾸면 주소창 `?price=…`가 바뀌고 새로고침해도 유지되는지 확인.
5. **검색 등록(권장)**: Google Search Console에 속성 추가 → `sitemap.xml` 제출.

### 애드센스 광고 자리
각 HTML에 주석으로 `[ADSENSE SLOT - 계산기 상단 / 계산기 아래 / 허브 상단]` 블록이 들어 있습니다.
승인 후 주석(`<!-- ... -->`)을 풀고 `ca-pub-XXXXXXXXXXXXXXXX`, `data-ad-slot="0000000000"`을 본인 값으로 바꾸면 됩니다.
(계산기 페이지에는 사이트 하단에 애드센스 자리 2개, 허브에 1개가 준비돼 있습니다.)

## 4. 플레이스홀더

| 토큰 | 의미 | 처리 |
|---|---|---|
| `{{SITE_URL}}` | 계산기 사이트 도메인 | `scripts/set_site_url.py`가 일괄 치환 |
| `{{BLOG_BASE}}` | 솔로수익노트 블로그 주소 | `set_site_url.py --blog-base …` |
| `{{POST_URL:N}}` | 블로그 N번 글 주소 | `set_site_url.py --post N=URL …` |

치환하지 않은 `{{POST_URL:N}}` 링크는 화면에서 JS가 자동으로 숨기므로, 깨진 링크가 노출되지는 않습니다.

## 5. 수치를 고칠 때

- 수수료율·세율·구간은 전부 `assets/js/data.js`에 있습니다. 여기만 고치고 `python3 tests/run_tests.py`를 다시 돌리면 됩니다.
- 테스트의 기대값(단위 테스트)은 기획안 기준이므로, 수치를 바꾸면 테스트 기대값도 함께 고쳐야 합니다.
- 수치를 바꾼 날짜는 각 HTML의 "기준일 2026-12-27" 문구와 `data.js`의 `asOf`도 함께 갱신하세요.

## 6. 자동 검증

```bash
python3 tests/run_tests.py     # quickjs 패키지 필요 (pip install quickjs)
```
기획안 단위 테스트 7건(계산기 1: 2건, 계산기 2: 3건, 계산기 3: 2건) + 경계값·예외 처리 + HTML↔JS id 연결 + JSON-LD 파싱을 검사합니다.
현재 결과: **142건 통과 / 0건 실패**.
