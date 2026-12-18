ALTER TABLE clearcents_user
    ADD COLUMN user_role VARCHAR(20) NOT NULL DEFAULT 'USER';

ALTER TABLE clearcents_user
    ADD CONSTRAINT chk_clearcents_user_role
        CHECK (user_role IN ('USER', 'ADMIN'));