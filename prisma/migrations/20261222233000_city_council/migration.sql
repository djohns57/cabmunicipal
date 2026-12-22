-- Concord City Council meetings and intelligence category.
ALTER TYPE "MeetingBody" ADD VALUE IF NOT EXISTS 'CITY_COUNCIL' AFTER 'TOWN_COUNCIL';
ALTER TYPE "IntelCategory" ADD VALUE IF NOT EXISTS 'CITY_COUNCIL' AFTER 'TOWN_COUNCIL';
