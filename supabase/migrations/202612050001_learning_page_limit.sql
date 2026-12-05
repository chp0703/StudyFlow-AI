-- Raise the Daily AI Learning page ceiling from 50 to 100 (same as Assessment).
-- The real limits stay 200,000 extracted characters and 50 MiB.
alter table app_private.materials
    drop constraint if exists materials_learning_limits,
    add constraint materials_learning_limits check (
        learning_status is null or (size_bytes <= 52428800 and page_count <= 100)
    );
