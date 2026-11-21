# 똥지도 안드로이드 앱 (Capacitor)

배포된 똥지도 웹을 그대로 띄우는 앱이다. 화면·API 는 전부 웹(Next.js)에 있고, 이 폴더는 껍데기만 담당한다.

- **웹을 배포하면 앱에도 바로 반영된다.** 앱을 다시 만들 필요 없음.
- 앱을 다시 빌드해야 하는 경우: 서버 주소, 아이콘, 권한, 앱 이름·버전을 바꿀 때.
- 웹 쪽 Server Action·로그인 쿠키·proxy 가 Next 서버에서 돌아가기 때문에 정적 파일로 묶는 방식은 쓰지 않는다.

```
mobile/
  capacitor.config.ts   # 앱 설정 (서버 주소는 .env 에서 읽음)
  .env.example          # CAP_SERVER_URL 템플릿
  www/                  # 오프라인 안내 화면만 (실제 화면은 서버에서)
  assets/logo.png       # 아이콘·스플래시 원본
  android/              # Capacitor 가 만든 안드로이드 프로젝트
```

## 준비물 (PC 에 한 번만)

- Node 22 이상
- [Android Studio](https://developer.android.com/studio) (Android SDK 포함)
- JDK 21 (Android Studio 에 들어 있는 것을 써도 됨)

## 처음 설정

```bash
cd mobile
npm install
cp .env.example .env        # CAP_SERVER_URL 을 배포 주소로 바꾼다 (끝에 / 없이)
```

`android/local.properties` 에 SDK 위치를 적는다. Android Studio 로 `android/` 를 한 번 열면 자동으로 만들어진다.

```properties
# 역슬래시(\) 대신 슬래시(/) 를 쓴다
sdk.dir=C:/Users/<사용자>/AppData/Local/Android/Sdk
```

## APK 만들기

```bash
cd mobile
npm run apk
```

결과물: `mobile/android/app/build/outputs/apk/debug/app-debug.apk`
이 파일을 폰으로 옮겨 설치하면 된다 (설정에서 "출처를 알 수 없는 앱 설치" 허용 필요).
USB 로 연결된 폰이 있으면 `adb install -r <apk 경로>` 로 바로 설치할 수 있다.

Android Studio 로 열어서 실행하려면 `npm run sync` 후 `npm run open`.

## 컴퓨터에서 바로 테스트 (에뮬레이터)

```bash
cd mobile
npm run emu      # 빌드 → 에뮬레이터 켜기 → 설치 → 실행을 한 번에
```

- 처음 한 번은 Android Studio → Device Manager 에서 가상 기기(예: Medium Phone)를 만들어 둔다.
- 기기 목록이 나오면 방향키로 고르고 Enter. 에뮬레이터가 꺼져 있으면 알아서 켠다.
- 에뮬레이터 창에서 마우스로 터치, 화면 아래 ◀ 버튼(또는 `Esc`)이 휴대폰 뒤로가기다.
- 웹을 다시 배포했으면 앱을 껐다 켜기만 하면 반영된다. 앱을 다시 빌드할 필요는 없다.

화면·기능만 빠르게 볼 거면 PC 크롬에서 배포 주소를 열고 개발자 도구(F12) → 기기 모드(`Ctrl+Shift+M`)로 봐도 거의 같다.
앱에서만 다른 것(뒤로가기 버튼, 위치 권한 창, 카카오 로그인이 앱 안에서 열리는지, 오프라인 화면)은 에뮬레이터나 실제 폰에서 확인한다.

## 카카오 콘솔 설정

앱은 웹 로그인을 앱 안에서 그대로 연다. 그래서 **웹과 같은 설정만 하면 되고, 안드로이드 플랫폼 등록은 필요 없다.**

- 카카오 로그인 리다이렉트 URI: `https://<배포 도메인>/api/auth/kakao/callback`
- JavaScript SDK 도메인 (지도): `https://<배포 도메인>`

로그인은 카카오 아이디·비밀번호 방식이다. 앱 안 웹뷰에서는 "카카오톡으로 로그인"이 나오지 않는다.
카카오톡 간편로그인이 필요해지면 외부 브라우저 + 딥링크 방식으로 바꾼다 (서버에 일회용 코드 교환 API 추가 필요).

## 자주 하는 작업

| 하고 싶은 것         | 방법                                                                             |
| -------------------- | -------------------------------------------------------------------------------- |
| 서버 주소 변경       | `.env` 의 `CAP_SERVER_URL` 수정 → `npm run apk`                                  |
| 아이콘·스플래시 변경 | `assets/logo.png` (1024×1024, 투명 배경) 교체 → `npm run assets` → `npm run apk` |
| 앱 버전 올리기       | `android/app/build.gradle` 의 `versionCode`(+1), `versionName`                   |
| 권한 추가            | `android/app/src/main/AndroidManifest.xml`                                       |

## 배포용(서명된) APK

플레이스토어에 올리거나 정식으로 나눠 줄 때만 필요하다. 팀 테스트는 디버그 APK 로 충분하다.

```bash
cd mobile/android
keytool -genkey -v -keystore ddongmap-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias ddongmap
cp keystore.properties.example keystore.properties   # 비밀번호 채우기
cd .. && npm run apk:release
```

- 결과물: `android/app/build/outputs/apk/release/app-release.apk`
- `*.jks`, `keystore.properties` 는 git 에 올라가지 않는다. **키를 잃어버리면 같은 앱으로 업데이트할 수 없으니 따로 안전하게 보관한다.**
- 플레이스토어는 AAB 를 받는다: `cd android && gradlew.bat bundleRelease`.
- 웹사이트만 감싼 앱은 플레이스토어 심사에서 반려될 수 있다.

## 내 PC 서버로 테스트 (배포 전)

- 에뮬레이터: `CAP_SERVER_URL=http://10.0.2.2:3000` (에뮬레이터에서 본 내 PC 주소)
- 실제 폰 (같은 와이파이): `CAP_SERVER_URL=http://<내 PC IP>:3000`

http 주소면 앱이 자동으로 평문 통신을 허용한다. 다만 아래 기능은 이 방식에서 동작하지 않으니 배포 주소로 확인한다.

- 카카오 지도: 그 주소가 JS SDK 도메인에 등록돼 있지 않음
- 카카오 로그인: 리다이렉트 URI 가 `localhost` 로 돼 있음
- `next dev` 를 IP 로 접속하면 Next 가 개발용 요청을 막을 수 있음 (`allowedDevOrigins`)

## 알아 둘 것

- **한글 경로:** 프로젝트 경로에 한글이 있으면 안드로이드 빌드가 기본적으로 거부된다. `android/gradle.properties` 의 `android.overridePathCheck=true` 로 풀어 두었다.
- **뒤로가기:** 휴대폰 뒤로가기는 `@capacitor/app` 이 웹의 뒤로가기로 넘겨준다. 웹(`src/components/useBackButton.ts`)이 열린 화면부터 닫는다.
- **위치 권한:** `AndroidManifest.xml` 에 위치 권한이 있어서, 웹의 `navigator.geolocation` 을 쓰면 안드로이드 권한 창이 뜬다.
- **오프라인:** 서버에 연결할 수 없으면 `www/offline.html` 이 보인다.
- **서버 쪽 앱 구분:** 앱의 User-Agent 끝에 `DdongMapApp` 이 붙는다. 앱에서만 다르게 처리할 게 생기면 이걸로 구분한다.
