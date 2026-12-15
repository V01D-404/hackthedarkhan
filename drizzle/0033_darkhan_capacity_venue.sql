ALTER TABLE event_settings DROP CONSTRAINT darkhan_capacity, DROP CONSTRAINT darkhan_fixed_limits;
--> statement-breakpoint
UPDATE event_settings SET capacity = 100, venue_confirmed = true, venue_name = 'Дархан-Уул аймгийн ЕБС-ийн 31 дүгээр сургууль'
WHERE event_id = 'darkhan-os-2027';
--> statement-breakpoint
ALTER TABLE event_settings ADD CONSTRAINT darkhan_fixed_limits CHECK (event_id <> 'darkhan-os-2027'
 OR (capacity = 100 AND max_team_size BETWEEN 1 AND 4 AND school_limit BETWEEN 1 AND 8 AND team_limit BETWEEN 1 AND 40));
