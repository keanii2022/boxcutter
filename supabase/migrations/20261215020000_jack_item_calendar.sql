-- Step 77.5: the open times a draft offered (start/end + English and Spanish wording) and how holding each one
-- went after the send (held / taken / failed), as one JSON value per item. Safe to run more than once.
-- The server works without it: drafts save without the times and sends fall back to reading them from the body.
alter table public.jack_items add column if not exists calendar jsonb;
