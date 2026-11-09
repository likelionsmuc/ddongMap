# ddongMap

내 주변 화장실 위치와 리뷰를 보여주는 지도 서비스.

## 시작하기

```bash
# 1. 의존성 설치 (커밋 메시지 템플릿도 자동 설정됨)
npm install

# 2. 환경변수 — .env.local 을 만들고 값 채우기
cp .env.example .env.local
#    DB_NAME 은 자기 전용 개발 DB (예: ddongmap_dev_semin)
#    TiDB 콘솔에서 먼저 만들어 두기: CREATE DATABASE ddongmap_dev_semin;

# 3. 내 DB 에 테이블 만들기
npm run db:migrate

# 4. 개발 서버
npm run dev
```

- http://localhost:3000 — 화면
- http://localhost:3000/api/health — DB 연결 확인 (`{"status":"ok","db":"up"}` 이면 정상)

VS Code 를 쓰면 추천 확장(Prettier, ESLint, Tailwind)을 설치하면 저장할 때 자동 포맷된다.

## 협업 규칙

브랜치·커밋·PR·코드·DB 규칙은 모두 [AGENTS.md](AGENTS.md) 에 있다. 작업 전에 한 번 읽을 것.
