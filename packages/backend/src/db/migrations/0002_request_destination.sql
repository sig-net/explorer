-- A request's destination is that of the first sign bidirectional event, by id, whose stored
-- inspection entry holds a cell of a tag the API's `decodeRequestCell` reads: `evm` for an empty or
-- `00` tag atom, `tron` for `01`, and null when no event has one. The body binds to this schema's
-- tables when the function is made.
CREATE FUNCTION request_destination(request_id text) RETURNS text
LANGUAGE sql STABLE
RETURN (
  SELECT CASE request_cell.tag WHEN '01' THEN 'tron' ELSE 'evm' END
  FROM events
  JOIN transactions ON transactions.hash = events.transaction_hash
  CROSS JOIN LATERAL (
    SELECT transactions.inspection -> 'requests' -> events.id::text -> 'cell' -> 'value' ->> 4 AS tag
  ) AS request_cell
  WHERE events.request_id = request_destination.request_id
    AND events.name = 'SignBidirectionalEvent'
    AND request_cell.tag IN ('', '00', '01')
  ORDER BY events.id
  LIMIT 1
);

ALTER TABLE requests
  ADD COLUMN destination text CONSTRAINT requests_destination_known
    CHECK (destination IN ('evm', 'tron'));

UPDATE requests SET destination = request_destination(request_id);

CREATE INDEX requests_destination_first_event_id ON requests (destination, first_event_id DESC);

-- The view is made again because `requests.*` expands to the columns `requests` had when it was made.
DROP VIEW lifecycle;

-- Each element of `events` is one event of the API's lifecycle, in emission order.
CREATE VIEW lifecycle AS
SELECT requests.*, request_events.events
FROM requests
CROSS JOIN LATERAL (
  SELECT
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', events.id,
          'name', events.name,
          'payload', encode(events.payload, 'hex'),
          'transactionHash', encode(events.transaction_hash, 'hex'),
          'blockHeight', transactions.block_height,
          'blockHash', encode(transactions.block_hash, 'hex'),
          'blockTime',
          to_char(transactions.block_time AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
          'roles', to_jsonb(events.contract_roles)
        ) || CASE
          WHEN events.name <> 'SignBidirectionalEvent' THEN '{}'::jsonb
          WHEN transactions.inspection IS NULL THEN '{"inspection": {"failed": "not inspected"}}'::jsonb
          WHEN transactions.inspection ? 'failed' THEN
            jsonb_build_object(
              'inspection',
              jsonb_build_object('failed', transactions.inspection -> 'failed')
            )
          WHEN request_inspection.entry IS NULL THEN
            '{"inspection": {"failed": "not inspected"}}'::jsonb
          WHEN request_inspection.entry ? 'failed' THEN
            jsonb_build_object(
              'inspection',
              jsonb_build_object('failed', request_inspection.entry -> 'failed')
            )
          ELSE
            jsonb_build_object(
              'inspection',
              jsonb_build_object(
                'callChains', transactions.inspection -> 'callChains',
                'requestCell', coalesce(request_inspection.entry -> 'cell', 'null'::jsonb)
              )
            )
        END
        ORDER BY events.id
      ),
      '[]'::jsonb
    ) AS events
  FROM events
  JOIN transactions ON transactions.hash = events.transaction_hash
  CROSS JOIN LATERAL (
    SELECT transactions.inspection -> 'requests' -> events.id::text AS entry
  ) AS request_inspection
  WHERE events.request_id = requests.request_id
) AS request_events;
