# DUOLINGO WORLD Electron MVP v8 — Vosk CSP Fix

## v8 핵심 수정

- Vosk 브라우저 번들이 내부적으로 문자열 기반 JavaScript 생성을 사용하는 문제에 맞춰 CSP에 `unsafe-eval`을 제한적으로 허용했습니다.
- 기존의 `wasm-unsafe-eval`만 허용할 때 발생하던 `Evaluating a string as JavaScript violates ...` 오류를 수정했습니다.
- Electron의 `contextIsolation`, `sandbox`, `nodeIntegration: false` 설정은 그대로 유지합니다.
- 기존 v7에 설치된 Vosk 모델 저장 위치를 그대로 사용하므로, 보통 모델을 다시 다운로드할 필요가 없습니다.


Azure 구독 없이 사용하는 오프라인 영어 음성인식 버전입니다.

## v7 핵심 수정

- Vosk-Browser 공식 데모와 같은 브라우저 호환 `.tar.gz` 모델을 직접 사용
- 기존 v6의 변환 모델 및 IndexedDB 캐시와 완전히 분리
- 사용자 PC의 로컬 HTTP 주소에서 모델을 제공해 Web Worker 호환성 개선
- 모델 로딩이 120초를 넘으면 무한 대기 대신 실제 오류 표시
- Vosk의 `error` 이벤트를 화면에 표시
- 기존 화면, 사이버펑크 스타일, HP 규칙과 데모 모드는 유지

## 실행

1. ZIP 파일을 완전히 압축 해제합니다.
2. `RUN_APP.cmd`를 실행합니다.
3. 설정에서 `VOSK OFFLINE`을 선택합니다.
4. `무료 영어 모델 설치`를 누릅니다.
5. 설치 후 마이크 버튼을 누르고 `The T cells sound the alarm!`을 말합니다.

v6에서 설치했던 모델은 v7에서 사용하지 않습니다. v7 모델을 한 번 새로 설치해야 합니다.
