-- IPv6 루프백으로 저장된 허용 주소를 IPv4 루프백으로 맞춘다.
DELETE FROM "company_allowed_ips" AS loopback
USING "company_allowed_ips" AS ipv4
WHERE loopback.company_id = ipv4.company_id
  AND lower(loopback.address) IN ('::1', '0:0:0:0:0:0:0:1')
  AND ipv4.address = '127.0.0.1';

UPDATE "company_allowed_ips"
SET "address" = '127.0.0.1', "updated_at" = CURRENT_TIMESTAMP
WHERE lower("address") IN ('::1', '0:0:0:0:0:0:0:1');
