# TerraPal (테라팔) v3.2 — 3D 로우폴리 크리처 서바이벌 웹 게임

각진 플랫 셰이딩(Low-Poly Faceted) 3D 오픈 필드에서 **200종 오리지널 크리처**를 발견·포획하고, 거점을 건축하며 알파 보스에 도전하는 브라우저 기반 웹 게임입니다.

- **바로 플레이 (GitHub Pages)**: https://winterboy7395-bot.github.io/terrapal-3d/
- **저장소**: https://github.com/winterboy7395-bot/terrapal-3d

## v3.2 주요 업데이트
### 1. 프로 모바일 조이스틱 & 썸아크 터치 UI
- **플로팅 아날로그 조이스틱**: 좌하단 터치 영역 아무 곳이나 누르면 손가락 위치에 조이스틱이 즉시 고정되며, 데드존(`0.10`), 가속 곡선(`^1.35`), 방향 화살표, `>=88%` 질주(Sprint) 글로우 피드백을 제공합니다.
- **오른손 썸아크 액션 버튼**: 대형 `공격`(`78px`) 버튼을 중심으로 `포획`, `대시`, `동작`, `동료` 버튼을 부채꼴로 배치했고 `conic-gradient` 쿨다운 스윕과 햅틱 피드백(`navigator.vibrate`)을 지원합니다.
- **멀티터치 카메라 & 핀치 줌**: 터치 드래그 회전 관성 감쇠 및 두 손가락 핀치 줌을 지원합니다.
- **스마트 타겟 어시스트**: 가까운 크리처를 향해 공격·스피어 조준을 자동 보정합니다.

### 2. 다층 지형 높낮이(Elevation) 개편
- 중앙 캠프 평원(`y ≈ 0`)을 중심으로 **연못 분지(`-1.84`)**, **완만한 초원 언덕(`+3~+6`)**, **외곽 바위 능선·설산 봉우리(`+10~+17.87`)**로 이어지는 입체 지형을 구현했습니다.
- 고도별 플랫 셰이딩 버텍스 컬러 적용: 모래 해안 → 캠프 흙바닥 → 초원 → 고원 세이지 → 바위 절벽 → 설산 봉우리.
- 급경사에서도 카메라가 지면 아래로 파고들지 않도록 **카메라 지면 클리어런스(`terrainHeight + 2.2`)**를 적용했습니다.

## 저장소 구조
- `index.html` — 배포용 통합 웹 게임 (PC/모바일 자동 감지, 무설치 실행)
- `manifest.webmanifest` — 모바일 홈 화면 추가(PWA) 매니페스트
- `.nojekyll` — GitHub Pages 정적 파일 서빙 설정
- `pc_modular.html` / `mobile_modular.html` — ES6 모듈형 PC/모바일 에디션
- `engine/` — 모듈형 게임 엔진 (`config.js`, `storage.js`, `audio.js`, `camera.js`, `asset-loader.js`, `world.js`, `entities.js`, `ui.js`, `main.js`)
- `tools/generate_glb_assets.py` — 17개 각진 플랫 셰이딩 PBR `.glb` 3D 모델 생성기 (Python 표준 라이브러리만 사용)

> 참고: 용량이 큰 바이너리 `.glb` 모델 파일(17개, 약 294KB)과 `engine/dex-data.js`(89KB)는 Google Drive 프로젝트 폴더에서 관리되며, GitHub의 `index.html`은 절차적 플랫 셰이딩 3D 지오메트리와 200종 도감을 내장해 단독 실행됩니다.

## 조작법
- **PC**: `WASD`/방향키 이동 · `Shift`/`Space` 질주/대시 · 좌클릭/`J` 공격 · 우드래그 회전 · 휠 줌 · `Q` 포획 · `E` 상호작용 · `F` 동반자 · `C` 제작 · `B` 건축 · `K` 도감
- **모바일**: 좌하단 플로팅 조이스틱 이동 · 우하단 썸아크 버튼 액션 · 빈 화면 드래그 회전 · 두 손가락 핀치 줌

## GitHub Pages 활성화 방법
1. 저장소 **Settings → Pages** 이동
2. **Build and deployment** → Source: **Deploy from a branch**
3. Branch: **`main`** / **`/ (root)`** 선택 후 **Save**
