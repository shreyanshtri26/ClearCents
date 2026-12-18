ALTER TABLE clearcents_user
    DROP CONSTRAINT chk_clearcents_user_currency;

ALTER TABLE clearcents_user
    ADD CONSTRAINT chk_clearcents_user_currency
        CHECK (currency IN ('USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR'));

ALTER TABLE notification
    DROP CONSTRAINT chk_notification_currency;

ALTER TABLE notification
    ADD CONSTRAINT chk_notification_currency
        CHECK (currency IN ('USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR'));
