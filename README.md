# 영수증AI (Receipt Mate)

> 영수증 한 장으로 시작하는 똑똑한 소비 관리

영수증 사진을 올리면 AI(Gemini)가 상호·날짜·품목·금액을 읽고, 사용자가 확인·수정한 뒤 저장합니다.
저장된 데이터로 소비 대시보드를 보여주고, "내 소비" 에 대해 질문하면 저장된 데이터만 근거로 답하는 AI 절약 코치가 있습니다.

## 구조

```
브라우저 (React + Vite + Recharts)  ← GitHub Pages 에 공개
   ├─ 로그인 / 데이터베이스 / 이미지 저장:  Supabase
   └─ AI 분석 · AI 코치:                   Supabase Edge Functions → Gemini API
                                           (Gemini 키는 Supabase Secrets 에만 저장)
```

- 내 데이터는 DB의 RLS(행 단위 보안)로 **본인만** 볼 수 있습니다.
- 영수증 이미지는 **비공개 저장소**에 있고, 볼 때만 잠깐 유효한 주소(서명 URL)를 씁니다.
- 대시보드 숫자는 저장된 데이터에서 직접 계산합니다. AI 코치도 서버가 집계한 숫자만 받아서 설명합니다.

> ⚠️ 이 저장소는 **공개(public)** 입니다. 코드에는 비밀번호·API 키를 절대 넣지 마세요.
> 이 프로젝트에서 코드에 들어가는 키는 Supabase **공개용(anon / publishable) 키** 뿐이고, 이 키는 RLS 때문에 공개되어도 안전합니다.
> **service_role(비밀) 키와 Gemini 키는 절대 GitHub에 올리지 마세요.**

---

## 따라 하기 (처음부터 끝까지)

예상 소요: 40~60분. 순서대로만 하세요.

### 0단계. 준비물

- GitHub 계정 (저장소: `dada-hvac/saejong`)
- Supabase 계정 (https://supabase.com, GitHub 로 가입 가능)
- Google AI Studio 계정 (https://aistudio.google.com, 구글 계정)

### 1단계. 코드를 GitHub 에 올리기

1. 이 압축 파일을 **내 컴퓨터에서 풀어** 주세요.
2. 브라우저에서 `https://github.com/dada-hvac/saejong` 을 엽니다.
3. 비어 있는 저장소 화면에서 **uploading an existing file** 링크를 누릅니다.
4. 압축을 푼 폴더 **안에 있는 것들**(`src` 폴더, `supabase` 폴더, `setup` 폴더, `index.html`, `package.json`, `vite.config.js`, `README.md`, `.gitignore`, `.env.example`)을 모두 끌어다 놓습니다.
   - 폴더 `receipt-mate` 자체가 아니라 **그 안의 내용물**을 올려야 합니다. (`package.json` 이 저장소 맨 처음 화면에 보여야 해요)
5. 아래쪽 **Commit changes** 를 누릅니다.

### 2단계. 배포 설정 파일 2개 만들기 (GitHub 웹에서 직접)

숨김 폴더(`.github`)는 끌어다 놓기가 불안정해서 웹에서 직접 만듭니다.

> 이 압축 파일에는 **이미 `.github/workflows/deploy.yml` 과 `.github/workflows/keepalive.yml` 이 들어 있습니다.**
> 숨김 폴더까지 함께 올라갔다면 이 단계는 건너뛰세요. (예전에 `.github/workflows/.github/workflows/` 처럼
> 폴더가 한 번 더 겹쳐 들어간 경우가 있는데, 그러면 워크플로가 실행되지 않습니다. 그때는 겹친 폴더를 지우고 아래 방법으로 다시 만드세요.)

1. 저장소 화면에서 **Add file → Create new file**.
2. 파일 이름 칸에 `.github/workflows/deploy.yml` 을 입력합니다. (슬래시 `/` 를 치면 폴더가 자동으로 만들어져요)
3. 올려 둔 `setup/deploy.yml` 의 내용을 **전부 복사해서** 붙여넣고 **Commit changes**.
4. 같은 방법으로 `.github/workflows/keepalive.yml` 을 만들고 `setup/keepalive.yml` 내용을 붙여넣습니다.

### 3단계. Supabase 프로젝트 만들기

1. Supabase → **New project**. 이름은 아무거나(예: `receipt-mate`), 비밀번호는 안전하게 저장, 지역은 가까운 곳(예: Seoul).
2. 만들어질 때까지 1~2분 기다립니다.

### 4단계. 데이터베이스 만들기

1. Supabase 왼쪽 메뉴 **SQL Editor** → New query.
2. 저장소의 `supabase/schema.sql` 내용을 **전부 복사해서 붙여넣고 Run**.
3. "Success" 가 나오면 완료. (왼쪽 **Table Editor** 에 `receipts`, `receipt_items` 가 보여야 해요)

### 5단계. 로그인 설정 (심사위원이 바로 가입할 수 있게)

1. **Authentication → Sign In / Providers → Email** 로 이동합니다.
2. **Confirm email**(이메일 확인) 옵션을 **끕니다.** 그래야 가입 후 메일 인증 없이 바로 쓸 수 있어요.
   - 메뉴 이름은 Supabase 화면 개편으로 조금 다를 수 있습니다. "이메일 확인" 관련 토글을 찾아서 끄면 됩니다.

### 6단계. Gemini API 키 발급

1. https://aistudio.google.com → **Get API key** → 키를 만들고 복사해 둡니다. (남에게 보이면 안 돼요)
2. AI Studio 의 사용량/속도 제한 화면에서 쓸 모델의 **무료 한도**를 확인해 두세요.

### 7단계. Edge Function 2개 올리기 (AI 기능)

1. Supabase 왼쪽 메뉴 **Edge Functions** → **Deploy a new function** (또는 Create) → **Via Editor** 를 선택합니다.
2. 함수 이름: `analyze-receipt` (정확히 이 이름)
   - 편집기에 있는 예시 코드를 지우고 `supabase/functions/analyze-receipt/index.ts` 내용을 **전부** 붙여넣은 뒤 **Deploy**.
3. 같은 방법으로 함수 이름 `coach`, 코드는 `supabase/functions/coach/index.ts`.
4. **Edge Functions → Secrets**(또는 Settings 의 Secrets)에서 비밀값을 추가합니다.
   - 이름 `GEMINI_API_KEY`, 값: 6단계에서 복사한 키
   - (선택) 이름 `GEMINI_MODEL`, 값: 사용할 모델 이름. 지정하지 않으면 코드의 기본값 `gemini-3.1-flash-lite` 를 씁니다.
     모델 이름이 맞는지, 무료 한도가 있는지는 AI Studio 에서 꼭 확인하세요. 오류가 나면 여기부터 의심하세요.
5. 두 함수 모두 **JWT 검증(Verify JWT)** 이 켜져 있어야 합니다. (기본값이 켜짐. 로그인한 사용자만 호출할 수 있어요)

### 8단계. 앱에 Supabase 주소/공개 키 알려주기

1. Supabase → **Project Settings → API** (또는 Connect 화면)에서 두 가지를 복사합니다.
   - **Project URL** (`https://xxxx.supabase.co`)
   - **공개용 키**: `anon` 또는 `publishable` 이라고 적힌 키 (**service_role / secret 키는 절대 아님!**)
2. GitHub 저장소 → **Settings → Secrets and variables → Actions → Variables 탭 → New repository variable**.
   - 이름 `VITE_SUPABASE_URL` / 값 Project URL
   - 이름 `VITE_SUPABASE_ANON_KEY` / 값 공개용 키
   - ※ 반드시 **Variables** 탭에 넣으세요. (Secrets 탭 아님)

### 9단계. 공개(배포)하기

1. GitHub 저장소 → **Settings → Pages** → **Source** 를 **GitHub Actions** 로 선택합니다.
2. **Actions** 탭 → 왼쪽의 **Deploy to GitHub Pages** → **Run workflow**.
3. 초록색 체크가 뜰 때까지 2~3분 기다립니다. (빨간 ✗ 가 뜨면 아래 "문제 해결" 을 보세요)
4. 완성 주소: **https://dada-hvac.github.io/saejong/**
   - 이 주소가 공모전에 제출할 **서비스 URL** 입니다.

### 10단계. 직접 써 보기 (꼭 하세요)

1. 주소에 접속 → 회원가입 → 로그인.
2. **대시보드 → 샘플 데이터로 체험하기** 를 눌러 화면을 확인합니다.
3. **영수증 올리기** 에서 **내 영수증(개인정보를 가린 것)** 사진을 올려 인식·수정·저장을 확인합니다.
4. **AI 코치** 에 "이번 달 소비를 요약해 줘" 를 질문해 봅니다.
5. 영수증 10장 정도로 인식 정확도를 점검하세요. 잘 안 읽히는 경우의 화면(노란색 "확인 필요")도 영상에 담으면 좋아요.

### 11단계(추가). 계정 관리·개인정보 최소화 적용하기

이미 코드에는 반영되어 있고, **Supabase 대시보드에서 사람이 직접 해야 하는 설정**만 남아 있습니다.

**A. 비밀번호 찾기·변경 (계정 관리 강화)**

1. **Authentication → URL Configuration**
   - **Site URL**: `https://dada-hvac.github.io/saejong/`
   - **Redirect URLs** 에 `https://dada-hvac.github.io/saejong/` 추가 (로컬 테스트용 `http://localhost:5173/` 선택)
2. **Authentication → Emails → SMTP Settings** 에서 **Custom SMTP** 켜기
   - Supabase 기본 메일 서버는 프로젝트 팀원 주소로만 발송됩니다. 일반 사용자에게 재설정 메일을 보내려면 외부 SMTP(예: Brevo, Resend)가 필요합니다.
   - 설정 전에는 "비밀번호를 잊으셨나요?" 를 눌러도 오류 문구만 뜨고 앱은 정상 동작합니다.
3. **Confirm email 은 지금처럼 꺼 두세요.** (심사위원이 바로 가입할 수 있어야 합니다)

**B. 월 요약 + 자동 삭제 (개인정보 최소화)**

1. **SQL Editor** 에서 `supabase/schema_v2_retention.sql` 을 붙여넣고 **Run** → Table Editor 에 `monthly_summaries` 확인
2. **Edge Functions** 에서 이름 **`retention-cleanup`** 으로 `supabase/functions/retention-cleanup/index.ts` 를 Deploy
   - 이 함수만 **Verify JWT 를 끕니다.** (사용자 로그인이 아니라 비밀 헤더로 보호합니다. `analyze-receipt`, `coach` 는 켜 둔 그대로)
3. **비밀값 `CRON_SECRET`** 을 32자 이상 무작위 문자열로 만들어 두 곳에 **똑같이** 넣습니다.
   - Supabase → Edge Functions → **Secrets**
   - GitHub → Settings → Secrets and variables → Actions → **Secrets** 탭 (※ `VITE_*` 는 기존처럼 Variables 탭)
4. `.github/workflows/retention.yml` 을 만듭니다. (압축 파일의 `setup/retention.yml` 내용을 붙여넣기)
5. **dry-run 먼저**: Actions → **Retention cleanup** → **Run workflow** → `dry_run = true` → 로그에서 `receipts_removed` 와 `failed: 0` 확인
6. 테스트 계정으로 `보관 기준일 이전 날짜`(예: 2026-09-01 이전)의 영수증을 저장한 뒤, 함수를 `{"dry_run": false, "only_user_id": "<테스트 계정 UUID>"}` 로 한 번만 호출해 실삭제가 정상인지 확인하세요.

> 자동 정리는 **매일 00:10(KST)** 에 돌지만 실제로 지우는 대상은 **월 단위**로만 바뀝니다.
> 보관 기준은 **이번 달 + 이전 3개월**이고, 삭제 **1개월 전부터** 앱 상단에 안내 배너가 뜨며, 남는 것은 월 요약(건수·총액·카테고리 합계·상위 매장/품목)입니다.

---

## 문제 해결

| 증상 | 확인할 것 |
|---|---|
| Actions 에서 빌드가 빨간 ✗ | 해당 실행을 눌러 오류 줄을 확인하고 내용을 복사해서 알려 주세요. 1단계에서 `package.json` 이 저장소 맨 위에 있는지 확인하세요. |
| 접속했는데 "설정이 아직 끝나지 않았어요" | 8단계 변수 이름 오타, Variables 탭에 넣었는지 확인 후 Actions 에서 다시 Run workflow. |
| 영수증 올리면 "서버에 AI 키가 설정되지 않았어요" | 7단계의 `GEMINI_API_KEY` Secret 등록 여부. |
| "AI 분석 중 오류" | 모델 이름(`GEMINI_MODEL`)이 올바른지, AI Studio 에서 키가 활성인지 확인. Supabase → Edge Functions → 해당 함수 → Logs 에서 자세한 오류를 볼 수 있어요. |
| "AI 사용량 한도에 도달" | 무료 한도 초과입니다. 잠시 후 재시도하거나 다른 무료 모델로 `GEMINI_MODEL` 변경. 시연 영상 촬영 전에 미리 연습해 두세요. |
| 로그인이 안 되고 "확인 메일을 보냈어요" 가 뜸 | 5단계의 이메일 확인 옵션이 켜져 있어요. 끄세요. |
| 저장할 때 "이미 등록된 영수증" | 같은 상호·날짜·금액이 이미 있어서 중복을 막은 정상 동작입니다. |
| HEIC(아이폰 원본) 사진이 안 열림 | 브라우저가 HEIC 를 못 여는 경우가 있어요. JPG 로 변환하거나 스크린샷으로 올리세요. |
| 며칠 뒤 접속이 안 됨 | Supabase 무료 프로젝트가 일시중지됐을 수 있어요. Supabase 대시보드에서 **Restore** 하세요. 심사 기간(12.12~12.18)과 시상식(12.22) 전에 접속해 확인하세요. |

## 개인정보와 보안 메모 (공모전 소개서에 써도 되는 내용)

- 계정별로 데이터가 분리됩니다. (DB 행 단위 보안 RLS, 이미지 저장소 경로 정책)
- 이미지는 비공개 저장소에 저장되고, 열람 시 1시간짜리 임시 주소를 사용합니다.
- API 키는 서버(Supabase Edge Function의 Secrets)에만 있고 브라우저 코드에는 없습니다.
- 사용자는 언제든 기록·이미지를 삭제할 수 있습니다. ("지출 내역" 화면 아래 "데이터 관리")
- 상세 영수증·이미지는 최근 4개월(이번 달 포함) 보관 후 **월 요약만 남기고 자동 삭제**됩니다. 삭제 1개월 전부터 앱 상단에서 미리 안내합니다. ("내 데이터 전체 삭제" 시 월 요약도 함께 삭제됩니다.)
- **한계**: 무료 Gemini API 사용 시 입력 데이터가 Google 서비스 개선에 사용될 수 있습니다. 그래서 개인정보가 보이는 영수증은 가려서 올리도록 안내하고 있고, 실서비스에서는 유료 티어로 전환해 해소할 계획입니다.

## 로컬에서 실행해 보고 싶다면 (선택, 필수 아님)

Node.js 20 이상이 필요합니다.

```bash
cp .env.example .env     # 파일을 열어 Supabase URL / 공개 키 입력
npm install
npm run dev
```
