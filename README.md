# Deep Tech Second Brain

과학 문헌을 위한 **로컬 우선(local-first) AI 지식관리 도구**의 작동하는 MVP.
논문·아티클·영상 노트를 저장하면 자동으로 **요약·태깅·복습카드·임베딩**을 생성하고,
전체 코퍼스에 **자연어로 질의**하며, 읽은 자료를 **지식 그래프**로 연결하고,
**망각곡선(FSRS)** 으로 복습시킨다.

> You read it, you own it, you remember it.

## 스크린샷

| 지식 그래프 (아이템–개념 네트워크) | 개념 클릭 → 자료 필터 |
|---|---|
| ![graph](docs/screenshots/06-graph.png) | ![graph filter](docs/screenshots/07-graph-filter.png) |

| 하이브리드 검색 + 인용 답변 | 망각곡선(FSRS) 복습 |
|---|---|
| ![search](docs/screenshots/04-search.png) | ![review](docs/screenshots/05-review.png) |

| 캡처 — 파일 드래그앤드롭 | 캡처 — URL(arXiv/PDF/아티클) |
|---|---|
| ![capture file](docs/screenshots/01-capture-file.png) | ![capture url](docs/screenshots/02-capture-url.png) |

| 라이브러리 |
|---|
| ![library](docs/screenshots/03-library.png) |

## 핵심 설계 결정

- **로컬 우선 / 의존성 최소**: 저장은 Node 내장 `node:sqlite` (네이티브 빌드 불필요).
  데이터는 `.data/brain.db` 에 사용자 디스크로 보관.
- **API 키 0 으로 동작**: 임베딩·요약·태깅·카드 생성이 전부 로컬 결정론적 휴리스틱.
  (추후 Claude / 온디바이스 모델을 같은 인터페이스 뒤로 교체 가능)
- **하이브리드 검색**: dense(임베딩 코사인) + sparse(BM25) 결합, 출처 인용 답변.
- **FSRS**: 표준 가중치로 구현한 망각곡선 스케줄러 (Again/Hard/Good/Easy).
- **지식 그래프**: TF-IDF 유사도 + 공유태그 + 공유저자 엣지. IDF로 일반 어휘를
  눌러 무관한 분야가 서로 연결되는 hairball 을 방지.

## 기능 (탭)

| 탭 | 설명 |
|---|---|
| Capture | **3가지 입력 모드**: ① 직접 입력 ② 파일 업로드(PDF·MD·TXT 자동 텍스트 추출) ③ GitHub URL(설명·README·토픽·언어 자동 분석) → 자동 요약/태깅/청킹/임베딩/카드 생성 |
| Library | 저장된 자료 목록 (요약·태그·메타데이터) |
| Search | 자연어 질의 → 하이브리드 랭킹 + 인용 답변 + 연도/유형 필터 |
| Review | FSRS 망각곡선 복습 (reveal → 4단계 채점) |
| Graph | **아이템–개념 지식 그래프**: 자료·태그·저자 노드, 공유 태그/저자가 허브 클러스터를 형성. 색상 구분·허브 크기·**호버 시 연결 강조**·범례로 한눈에 파악 |

### 자동 인제스트 (파일 / GitHub)
- **파일**: `POST /api/ingest/file` (multipart). PDF는 `pdfjs-dist`로 텍스트 추출(네이티브 빌드 불필요), MD는 마크다운 정리 후 인제스트.
- **GitHub**: `POST /api/ingest/github` { url }. GitHub API로 메타데이터+README(raw)를 가져와 토픽·언어를 태그로 사용. `owner/repo` 약식도 지원.

## 실행

```bash
npm install
npm run dev      # http://localhost:3100
npm run seed     # 8개 딥테크 예시 자료 시드 (서버 실행 중)
npm test         # API 통합 테스트 11개 (서버 실행 중)
npm run build    # 프로덕션 빌드 + 타입체크
```

## 구조

```
app/
  page.tsx                 탭 셸
  components/              Capture · Library · Search · Review · Graph
  api/                     health · items · search · review/{next,grade} · graph
                           · ingest/file · ingest/github
lib/
  db.ts                    node:sqlite 스키마/연결
  text.ts                  토크나이즈·문장분리·불용어
  embed.ts                 결정론적 해시 임베딩 + 코사인
  summarize.ts             추출 요약·키워드 태그·클로즈 카드
  ingest.ts                캡처 파이프라인 (extraTags 병합)
  extract.ts               파일 텍스트 추출 (PDF/MD/TXT) + 마크다운 정리
  github.ts                GitHub repo 메타데이터+README → 인제스트 입력
  search.ts                하이브리드(BM25+dense) 검색 + 인용 답변
  fsrs.ts                  FSRS 스케줄러
  graph.ts                 아이템–개념 지식 그래프 빌더 (태그/저자 허브)
tests/api.test.mjs         E2E 통합 테스트
scripts/seed.mjs           예시 데이터 시드
```

## 다음 단계 (계획서 참조)

PDF/arXiv/YouTube 실제 인제스트, GROBID 논문 파싱, 로컬/Claude 임베딩 교체,
Obsidian 플러그인 트랙, BYOK 결제. 자세한 시장조사·로드맵은
[`../deeptech-second-brain-plan.md`](../deeptech-second-brain-plan.md).
