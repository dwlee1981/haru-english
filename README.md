# 하루 영어 · 하루 중국어 · 하루 일본어

한국어 사용자를 위한 생활 영어·중국어·일본어 학습 웹앱입니다. 화면 위의 버튼으로 세 과정을 오갑니다. 휴대폰과 PC 브라우저에서 같은 화면을 쓰고, 홈 화면에 설치할 수 있습니다.

- 52주 과정. 생활 영어(1~8주), 업무 영어(9~16주), 여행과 관계, 설명과 요약, 의견과 협상, 종합 프로젝트(49~52주)
- 초급·중급·고급 과정. 52주와 별개로, 문형을 중심으로 새로 쓴 짧은 과정입니다. 레벨마다 두 단계, 수업 14개, 표현 36개이며 과정 탭에서 고르면 오늘 화면에 나옵니다. 진도는 과정마다 따로 셉니다
- 언어마다 52주 수업 364개와 레벨 수업 42개, 표현 1,044개, 문장마다 음원
- 중국어는 간체자와 병음을 함께 보여 주고, 한자나 병음 어느 쪽으로 답해도 됩니다. 성조와 발음은 과정 탭의 발음 길잡이에서 익힙니다
- 일본어는 한자 위에 후리가나(또는 로마자)를 붙여 보여 주고, 한자·가나·로마자 어느 쪽으로 답해도 됩니다. 과정 탭에 소리가 나는 가나 표가 있습니다
- 듣기 → 새 표현 → 단어 바꿔 말하기 → 역할극 → (읽기) → 실전 과제
- 연습 탭에서 수업 밖 연습을 고를 수 있음. 오늘 화면은 지금 난도에 맞는 연습을 날마다 하나씩 권함
  - 문형 노트 30개(초급·중급·고급 각 10개), 주제별 단어 12주제 120개, 비슷한 소리 구별 8묶음 40쌍 (언어마다)
  - 배운 문장 받아쓰기, 마친 수업의 대화 따라 말하기(녹음해 비교), 약한 표현 다시 떠올리기
- 배운 표현은 1·3·8·20·50·120·240일 간격으로 복습. 틀리면 다음 날 다시 묻고 간격을 절반 단계로 되돌림. 12개씩 끊어 하고, 하루 권장량은 학습 목표에 따라 12·24·36개
- 로그인 없이 사용 가능. 로그인하면 기기 간 기록이 자동으로 합쳐짐. 세 과정의 진도와 복습은 따로 셈

## 실행

Node.js 22.18 이상이 필요합니다.

```sh
npm ci
npm run dev
```

| 명령 | 하는 일 |
|---|---|
| `npm test` | 콘텐츠 검수, 채점·복습·병합 규칙 시험 |
| `npm run e2e` | Edge로 전체 흐름 시험(모의 서버 사용). Chrome은 `E2E_BROWSER=chrome` |
| `npm run fonts` | 화면과 수업에 쓰인 글자만 담아 글꼴 다시 만들기 |
| `npm run pinyin` | 중국어 수업의 병음 다시 만들기 |
| `npm run yomi` | 일본어 수업의 읽기 다시 만들기 |
| `npm run build` | 타입 검사 후 `dist` 생성 |
| `npm run deploy` | 시험, 빌드, Cloudflare 배포 |

## 기기 간 이어하기 (Supabase)

1. Supabase SQL Editor에서 [sync.sql](sync.sql)을 실행합니다. 이미 `study_backups` 테이블이 있으면 건너뜁니다.
2. `.env.local`에 공개용 값 두 개를 넣고 다시 빌드합니다. `VITE_`로 시작하는 값은 누구나 볼 수 있으므로 비밀 키를 넣지 마세요.

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

3. Supabase의 Authentication > URL Configuration에서 Site URL과 Redirect URLs에 배포 주소를 넣습니다. 가입 확인과 비밀번호 재설정 메일의 링크에 쓰입니다.
4. 혼자 쓴다면 계정을 만든 뒤 신규 가입을 꺼 두세요.

기록은 먼저 기기에 저장되고, 로그인한 동안 자동으로 서버와 합쳐집니다. 학습 중에는 1분에 한 번까지만 저장하고 수업을 나가거나 화면을 닫을 때 바로 저장합니다. 서버의 기록이 바뀌지 않았으면 버전 번호만 확인해 전송량을 아낍니다. 무료 프로젝트는 약 1주일 쓰지 않으면 정지될 수 있습니다. 정지되어도 학습은 되며, Supabase 대시보드에서 프로젝트를 다시 켜면 기기의 기록이 합쳐집니다.

## 배포 (Cloudflare Workers 정적 자산)

```sh
npx wrangler login
npm run deploy
```

처음 배포할 때 계정의 `workers.dev` 하위 도메인을 정하라는 안내가 나올 수 있습니다. 이후에는 `npm run deploy`만 실행하면 됩니다. 앱 이름은 [wrangler.jsonc](wrangler.jsonc)의 `name`에서 바꿉니다.

## 수업 고치기

영어는 `src/content/w1.txt`~`w52.txt`, 중국어는 `src/content/zh`, 일본어는 `src/content/ja` 폴더의 같은 이름 파일에 주차별 수업이 들어 있습니다. 세 과정의 형식은 같습니다. `w101.txt`~`w106.txt`는 레벨 과정으로, 차례로 초급 1·2단계, 중급 1·2단계, 고급 1·2단계입니다. 단원 이름은 레벨 이름과 같아야 합니다. 줄 첫 글자가 종류를 뜻합니다.

| 표시 | 내용 |
|---|---|
| `W` | 주제 \| 단원 \| 소개 (52주 과정은 `year.json`과 같아야 함) |
| `#` | 수업 제목 \| 상황 |
| `A`, `B` | 대사 \| 해석 (A는 여성, B는 남성 음성) |
| `Q` | 질문 \| 정답 \| 오답 \| 오답 |
| `P` | 표현 \| 뜻 \| 설명 \| 바꿔 말할 뜻 \| 바꾼 문장 \| 다른 정답(세미콜론으로 구분) |
| `R` | 제목 \| 글 \| 질문 \| 정답 \| 오답 \| 오답 |
| `M` | 과제 \| 점검 항목(세미콜론으로 구분) \| 예시 답안 |

문형 노트, 주제별 단어, 소리 구별은 같은 폴더의 `notes.txt`, `words.txt`, `pairs.txt`에 있습니다. 완료 기록과 복습 카드가 순서로 만든 번호를 쓰므로 새 항목은 끝에 더합니다.

| 파일 | 표시 | 내용 |
|---|---|---|
| `notes.txt` | `N` | 난도 \| 제목 \| 문형 \| 설명 \| 헷갈리는 점 |
| | `E` | 예문 \| 해석 \| 다른 정답 (문형마다 4개) |
| | `Q` | 질문 \| 정답 \| 오답 \| 오답 |
| `words.txt` | `T` | 난도 \| 주제 |
| | `V` | 단어 \| 뜻 \| 예문 \| 예문 해석 \| 다른 정답 (주제마다 10개) |
| `pairs.txt` | `S` | 제목 \| 설명 |
| | `P` | 말 \| 읽기 \| 뜻 \| 말 \| 읽기 \| 뜻 (묶음마다 5쌍) |

Cloudflare 무료 요금제는 배포마다 파일 20,000개까지 받습니다. 음원이 약 15,900개이므로 `npm test`가 19,000개를 넘으면 실패합니다.

고친 뒤 `npm run fonts`와 음원 만들기를 실행하고 `npm test`로 누락을 확인합니다. 음성 도구는 용량이 커서 앱 의존성에 넣지 않았습니다. 별도 폴더에 설치하고 `TTS_DIR`로 알려 주세요. 첫 실행 때 약 330MB 모델을 내려받습니다.

```sh
npm i --prefix ../tts kokoro-js @breezystack/lamejs
TTS_DIR=../tts npm run audio
```

양이 많으면 `node scripts/make-audio.mjs 0/6`부터 `5/6`까지 여섯 개를 함께 실행합니다. 바뀐 문장의 예전 음원은 `npm test`가 알려 주니 지우세요.

### 중국어 수업을 고쳤을 때

1. 병음을 다시 만듭니다. `npm i --prefix ../pinyin pinyin-pro` 뒤 `PINYIN_DIR=../pinyin npm run pinyin`. 여러 소리로 읽는 글자가 틀리면 [make-pinyin.mjs](scripts/make-pinyin.mjs)의 규칙에 더합니다.
2. `npm run fonts`를 실행합니다. 한자는 기기의 중국어 글꼴로 보이므로 담지 않습니다.
3. 음원을 만듭니다. 이미 있는 파일은 건너뜁니다.

```sh
pip install sherpa-onnx lameenc numpy pyworld-prebuilt
KOKORO_ZH_DIR=../kokoro-multi-lang-v1_1 npm run audio:zh
```

모델 주소는 [make-audio-zh.py](scripts/make-audio-zh.py) 머리말에 있습니다. 양이 많으면 `python scripts/make-audio-zh.py 0/8`부터 `7/8`까지 함께 실행합니다.

만든 뒤 [check-audio-zh.py](scripts/check-audio-zh.py)를 `fix`로 실행하면 짧은 말 첫머리의 군소리를 잘라 냅니다. `fix` 없이 실행하면 음성 인식 결과가 다른 음원을 적습니다. `new`를 더하면 아직 커밋하지 않은 음원만 다루며, 일본어 점검에도 쓸 수 있습니다.

단어 하나짜리 음원은 엔진이 자주 뭉개므로, 영어와 중국어 일부는 앞말을 붙여 읽힌 뒤 잘라 낸 후보 가운데 인식기가 알아듣는 것을 골라 넣었습니다. 지우고 다시 만들면 품질이 달라질 수 있습니다.

중국어 음성은 [Kokoro-82M v1.1-zh](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh)(Apache-2.0)의 zf_001, zm_009로 만들었습니다. 병음은 pinyin-pro(MIT)로 만든 뒤 틀린 곳을 바로잡았습니다.

### 일본어 수업을 고쳤을 때

1. 읽기를 다시 만듭니다. `pip install pyopenjtalk-plus` 뒤 `npm run yomi`. 틀린 읽기는 [make-yomi.py](scripts/make-yomi.py)의 `FIX`에 더합니다.
2. `npm run fonts`를 실행합니다. 한자와 가나는 기기의 일본어 글꼴로 보이므로 담지 않습니다.
3. 음원을 만듭니다. [VOICEVOX CORE](https://github.com/VOICEVOX/voicevox_core) 0.17의 파이썬 패키지, ONNX Runtime, Nemo 음성 모델 `n0.vvm`이 필요합니다.

```sh
pip install lameenc numpy pyopenjtalk-plus
VOICEVOX_DIR=../voicevox npm run audio:ja
```

양이 많으면 `python scripts/make-audio-ja.py 0/4`부터 `3/4`까지 함께 실행합니다. 엔진이 잘못 읽는 문장은 [speak-ja.json](scripts/speak-ja.json)에 읽힐 글을 적습니다. [check-audio-ja.py](scripts/check-audio-ja.py)는 음성 인식 결과가 수업의 읽기와 다른 음원을 적습니다.

일본어 음성은 **VOICEVOX Nemo**의 여성 1, 남성 2로 만들었습니다. 음원을 다시 쓸 때는 'VOICEVOX Nemo'를 표기하고 [이용 규약](https://voicevox.hiroshiba.jp/nemo/term/)을 따라야 합니다. 기계 학습에는 쓸 수 없습니다.

영어 음성은 [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)(Apache-2.0)으로 만들었습니다. 글꼴은 Jua, Gowun Dodum, Nunito, M PLUS Rounded 1c(병음)이며 라이선스(OFL)는 `src/fonts`에 있습니다.

## 개인정보

직접 쓴 답변과 음성은 저장하거나 앱 서버로 보내지 않습니다. 말하기의 음성 인식은 동의한 뒤에만 켜지며, 브라우저에 따라 음성이 Google이나 Apple로 전송될 수 있습니다. 따라 말하기의 녹음은 기기의 메모리에만 있다가 화면을 떠나면 사라집니다.
