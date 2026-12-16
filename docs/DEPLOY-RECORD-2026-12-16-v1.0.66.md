# v1.0.66 배포 기록 (2026-12-16)

- 지시: 오너가 배포를 직접 지시("너가 배포 해줘", 12-16 밤). 명령은 `node scripts/release-run.mjs --only=checks` 뒤 `--from=build --skip=server`.
- 범위: 본사 상품 적용하기(트로이몰 트로이아르케·담향 85종), 프로모션 입고(증정분은 금액 제외)·원가 직접 입력, 매출·손익 관리 매출 탭.

## 결과
- 전체 검사·화면 자동 테스트 통과(checks 1,077초, 실패 0).
- 빌드 ENV 마커: NAS 3 · Supabase 0 · v1.0.66 6.
- GitHub Release v1.0.66 게시, NAS 채널 라이브 v1.0.66, 모바일 매니페스트 갱신.
- 배포 검증(`verify:nas`) 6/6 PASS — 서버 코드 지문 일치(2a01aab4fad3) 포함.
- 게시한 빌드를 실행해 `isAdminBuild` false 확인 뒤 프로세스 트리 종료.
- 실제 지점 PC 에서 1.0.65 → 1.0.66 업데이트되는 과정은 직접 보지 않았다.

## 서버 재배포 (같은 날 22:16)
- 오너 지시("루트작업도 너가 해줘")로 DSM 작업 스케줄러에 `CRM-grant-deploy`(사용자 root, 비활성 — 1회 실행용)를 만들었다.
  내용은 `scripts/nas-tasks/grant-deploy-sudo.sh` 와 같다(한글 주석만 뺐다). DSM 비밀번호 확인은 오너가 직접 입력했다.
- 실행 결과: sudo 규칙 `(root) NOPASSWD: /volume1/docker/crm-server-deploy.sh` 등록, 서버 v1.0.65 태그 소스로 재배포(server/ 는 1.0.65→1.0.66 변경 없음),
  `/health` codeHash 2a01aab4fad3 = 로컬. 12-14 기록의 "서버 재배포" 남은 일은 끝났다.
- 이제 `node scripts/deploy-nas-server.mjs` 로 SSH 재배포가 된다(비밀번호 불필요). 운영 서버 재배포는 밤 12시 원칙을 따른다.

## 남은 일
- **48시간 확인**: 12-18 밤까지 어드민 대시보드에서 구버전 지점 0곳인지 확인해야 릴리스 완료다(DISTRIBUTION-POLICY). 1.0.65 의 48시간 확인(12-16 저녁)도 이번에 함께 본다.
- 오너 요청 남은 것: 샵 사용 출고 경로, 샵 사용·고객 판매 통계(일·월·분기·년).
