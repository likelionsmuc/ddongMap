-- =====================================================================
-- ddongMap DB 스키마 (TiDB Cloud Starter / MySQL 8 호환)
--
-- 실행 방법
--   TiDB Cloud 콘솔 > SQL Editor 에 이 파일 전체를 붙여넣고 실행
--   (IF NOT EXISTS 로 작성되어 있어 여러 번 실행해도 기존 데이터는 지워지지 않음)
--
-- TiDB 참고사항
--   - 공간(GIS) 타입 미지원 → 위도/경도는 DECIMAL 로 저장하고 범위 조회
--   - CHECK 제약은 무시될 수 있음 → 값 검증은 Spring(@Min/@Max 등)에서도 반드시 할 것
--   - AUTO_INCREMENT 값은 연속적이지 않을 수 있음 (정상)
-- =====================================================================

CREATE DATABASE IF NOT EXISTS ddongmap
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_general_ci;

USE ddongmap;

-- ---------------------------------------------------------------------
-- 회원
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                BIGINT       NOT NULL AUTO_INCREMENT,
  provider          VARCHAR(20)  NOT NULL COMMENT 'KAKAO 등 소셜 로그인 제공자',
  provider_id       VARCHAR(100) NOT NULL COMMENT '제공자 쪽 회원 고유번호',
  nickname          VARCHAR(30)  NOT NULL,
  profile_image_url VARCHAR(500)     NULL,
  role              VARCHAR(20)  NOT NULL DEFAULT 'USER' COMMENT 'USER / ADMIN',
  created_at        DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at        DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  deleted_at        DATETIME(6)      NULL COMMENT '탈퇴 시각 (soft delete)',
  PRIMARY KEY (id),
  UNIQUE KEY uk_users_provider (provider, provider_id)
) COMMENT = '회원';

-- ---------------------------------------------------------------------
-- 화장실
--   컬럼 구성은 공공데이터포털 '전국공중화장실표준데이터' 기준
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS toilets (
  id                 BIGINT        NOT NULL AUTO_INCREMENT,
  name               VARCHAR(100)  NOT NULL,
  category           VARCHAR(20)       NULL COMMENT 'PUBLIC(공중) / OPEN(개방) / ETC',
  road_address       VARCHAR(255)      NULL COMMENT '도로명주소',
  lot_address        VARCHAR(255)      NULL COMMENT '지번주소',
  latitude           DECIMAL(10,7) NOT NULL COMMENT '위도 (WGS84)',
  longitude          DECIMAL(10,7) NOT NULL COMMENT '경도 (WGS84)',
  open_hours         VARCHAR(100)      NULL COMMENT '개방시간 원문 (예: 09:00~18:00, 24시간)',
  is_unisex          TINYINT(1)        NULL COMMENT '남녀공용 여부',
  has_disabled_stall TINYINT(1)        NULL COMMENT '장애인용 칸 유무',
  has_diaper_table   TINYINT(1)        NULL COMMENT '기저귀교환대 유무',
  has_emergency_bell TINYINT(1)        NULL COMMENT '비상벨 유무',
  has_cctv           TINYINT(1)        NULL COMMENT '입구 CCTV 유무',
  manage_agency      VARCHAR(100)      NULL COMMENT '관리기관',
  phone              VARCHAR(30)       NULL COMMENT '관리기관 전화번호',
  source             VARCHAR(20)   NOT NULL COMMENT 'PUBLIC_DATA / USER',
  external_id        VARCHAR(50)       NULL COMMENT '공공데이터 관리번호 (재수집 시 중복 방지)',
  created_by         BIGINT            NULL COMMENT '유저가 등록한 경우 등록자',
  status             VARCHAR(20)   NOT NULL DEFAULT 'ACTIVE' COMMENT 'ACTIVE / PENDING(검수대기) / CLOSED',
  rating_sum         INT           NOT NULL DEFAULT 0 COMMENT '별점 합계 (평균 = rating_sum / review_count)',
  review_count       INT           NOT NULL DEFAULT 0,
  created_at         DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at         DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uk_toilets_external (source, external_id),
  KEY idx_toilets_lat_lng (latitude, longitude),
  KEY idx_toilets_created_by (created_by),
  CONSTRAINT fk_toilets_created_by FOREIGN KEY (created_by) REFERENCES users (id)
) COMMENT = '화장실';

-- ---------------------------------------------------------------------
-- 리뷰 (화장실당 1인 1리뷰, 수정 가능)
--   리뷰 작성/수정/삭제 시 같은 트랜잭션에서 toilets.rating_sum, review_count 갱신
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reviews (
  id         BIGINT        NOT NULL AUTO_INCREMENT,
  toilet_id  BIGINT        NOT NULL,
  user_id    BIGINT        NOT NULL,
  rating     TINYINT       NOT NULL COMMENT '1~5',
  content    VARCHAR(1000)     NULL,
  created_at DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uk_reviews_toilet_user (toilet_id, user_id),
  KEY idx_reviews_toilet_created (toilet_id, created_at),
  KEY idx_reviews_user (user_id),
  CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT fk_reviews_toilet FOREIGN KEY (toilet_id) REFERENCES toilets (id),
  CONSTRAINT fk_reviews_user   FOREIGN KEY (user_id)   REFERENCES users (id)
) COMMENT = '리뷰';

-- ---------------------------------------------------------------------
-- 리뷰 사진 (파일은 S3 등 외부 스토리지, DB에는 URL만)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS review_images (
  id         BIGINT       NOT NULL AUTO_INCREMENT,
  review_id  BIGINT       NOT NULL,
  url        VARCHAR(500) NOT NULL,
  sort_order TINYINT      NOT NULL DEFAULT 0,
  created_at DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY idx_review_images_review (review_id, sort_order),
  CONSTRAINT fk_review_images_review FOREIGN KEY (review_id) REFERENCES reviews (id) ON DELETE CASCADE
) COMMENT = '리뷰 사진';

-- ---------------------------------------------------------------------
-- 리뷰 태그 (빠른 선택 태그)
--   사용 코드 예시: HAS_PAPER(휴지있음), NO_PAPER(휴지없음), HAS_BIDET(비데),
--                  CLEAN(깨끗함), DIRTY(더러움), LONG_LINE(줄김), HAS_LOCK(잠금잘됨)
--   코드 목록은 Spring enum 으로 관리
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS review_tags (
  review_id BIGINT      NOT NULL,
  tag       VARCHAR(30) NOT NULL,
  PRIMARY KEY (review_id, tag),
  KEY idx_review_tags_tag (tag),
  CONSTRAINT fk_review_tags_review FOREIGN KEY (review_id) REFERENCES reviews (id) ON DELETE CASCADE
) COMMENT = '리뷰 태그';

-- ---------------------------------------------------------------------
-- 즐겨찾기
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bookmarks (
  user_id    BIGINT      NOT NULL,
  toilet_id  BIGINT      NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (user_id, toilet_id),
  KEY idx_bookmarks_toilet (toilet_id),
  CONSTRAINT fk_bookmarks_user   FOREIGN KEY (user_id)   REFERENCES users (id),
  CONSTRAINT fk_bookmarks_toilet FOREIGN KEY (toilet_id) REFERENCES toilets (id)
) COMMENT = '즐겨찾기';
