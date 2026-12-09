-- Sample books for Fieldnote Studio LLC, a nine-person brand studio.
-- October–December 2026. Rebuild with: npm run db:seed

BEGIN;

INSERT INTO accounts (id, name, account_type, institution, last4, currency, opened_on) VALUES
  (1, 'Operating', 'checking', 'Harborlight Bank', '4418', 'USD', '2022-03-14'),
  (2, 'Payroll', 'checking', 'Harborlight Bank', '9026', 'USD', '2022-03-14'),
  (3, 'Tax reserve', 'savings', 'Harborlight Bank', '2281', 'USD', '2023-01-09'),
  (4, 'Studio card', 'credit', 'Harborlight Visa', '6704', 'USD', '2024-06-02');

INSERT INTO transactions (
  account_id, posted_on, description, payee, category, amount_cents, status, reference
) VALUES
  (1, '2026-10-01', 'OPENING BALANCE', 'Harborlight Bank', 'Opening balance', 4250000, 'posted', 'OPEN-2026-10'),
  (1, '2026-10-16', 'ACH CREDIT LUMEN GROCERY CO INV-1042', 'Lumen Grocery Co.', 'Client payment', 1845000, 'posted', 'INV-1042'),
  (1, '2026-10-16', 'RENT NOV PIKE PLACE LOFTS', 'Pike Place Lofts', 'Rent', -620000, 'posted', 'RENT-2026-11'),
  (1, '2026-10-19', 'ADOBE *CREATIVE CLOUD', 'Adobe', 'Software', -7999, 'posted', NULL),
  (1, '2026-10-20', 'FIGMA ORGANIZATION 6 SEATS', 'Figma', 'Software', -45000, 'posted', NULL),
  (1, '2026-10-22', 'CHECK 1044 MARA ELLISON', 'Mara Ellison', 'Contract labor', -180000, 'posted', 'CHK-1044'),
  (1, '2026-10-28', 'SEATTLE CITY LIGHT', 'Seattle City Light', 'Utilities', -18640, 'posted', NULL),
  (1, '2026-10-30', 'TRANSFER TO PAYROLL', 'Payroll', 'Transfer', -1822000, 'posted', 'XFER-PAY-1030'),
  (1, '2026-10-31', 'TRANSFER TO TAX RESERVE', 'Tax reserve', 'Transfer', -450000, 'posted', 'XFER-TAX-1031'),
  (1, '2026-11-03', 'ACH CREDIT OAK AND IRON INV-1048', 'Oak & Iron Hospitality', 'Client payment', 960000, 'posted', 'INV-1048'),
  (1, '2026-11-05', 'CAMBIA HEALTH SMALL GROUP', 'Cambia Health', 'Insurance', -214500, 'posted', NULL),
  (1, '2026-11-06', 'WIRE MARA ELLISON PO-81', 'Mara Ellison', 'Contract labor', -240000, 'posted', 'WIRE-19'),
  (1, '2026-11-07', 'BLICK ART MATERIALS', 'Blick Art Materials', 'Supplies', -12840, 'posted', NULL),
  (1, '2026-11-09', 'SEATTLE PUBLIC UTILITIES', 'Seattle Public Utilities', 'Utilities', -9420, 'posted', NULL),
  (1, '2026-11-12', 'ACH CREDIT NORTHLINE BOOKS INV-1051', 'Northline Books', 'Client payment', 2750000, 'posted', 'INV-1051'),
  (1, '2026-11-13', 'TRANSFER TO PAYROLL', 'Payroll', 'Transfer', -1864000, 'posted', 'XFER-PAY-1113'),
  (1, '2026-11-14', 'SLACK TECHNOLOGIES', 'Slack', 'Software', -8750, 'posted', NULL),
  (1, '2026-11-16', 'CANON ON UNION CLIENT LUNCH', 'Canon', 'Meals', -8640, 'posted', NULL),
  (1, '2026-11-20', 'GOOGLE WORKSPACE', 'Google Workspace', 'Software', -14400, 'posted', NULL),
  (1, '2026-11-25', 'ACH CREDIT HALCYON HOTELS INV-1055', 'Halcyon Hotels', 'Client payment', 1420000, 'posted', 'INV-1055'),
  (1, '2026-11-27', 'TRANSFER TO PAYROLL', 'Payroll', 'Transfer', -1864000, 'posted', 'XFER-PAY-1127'),
  (1, '2026-11-30', 'TRANSFER TO TAX RESERVE', 'Tax reserve', 'Transfer', -380000, 'posted', 'XFER-TAX-1130'),
  (1, '2026-12-01', 'RENT DEC PIKE PLACE LOFTS', 'Pike Place Lofts', 'Rent', -620000, 'posted', 'RENT-2026-12'),
  (1, '2026-12-03', 'PAYMENT HARBORLIGHT VISA 6704', 'Studio card', 'Card payment', -112464, 'posted', 'CARD-1203'),
  (1, '2026-12-04', 'DROPBOX BUSINESS', 'Dropbox', 'Software', -2400, 'posted', NULL),
  (1, '2026-12-05', 'USPS POSTAGE', 'USPS', 'Postage', -2460, 'posted', NULL),
  (1, '2026-12-08', 'ACH CREDIT MARROW GOODS INV-1060', 'Marrow Goods', 'Client payment', 640000, 'pending', 'INV-1060'),

  (2, '2026-10-30', 'TRANSFER FROM OPERATING', 'Operating', 'Transfer', 1822000, 'posted', 'XFER-PAY-1030'),
  (2, '2026-10-31', 'GUSTO PAYROLL WAGES', 'Gusto', 'Payroll', -1684500, 'posted', 'PAY-2026-10-31'),
  (2, '2026-10-31', 'GUSTO PAYROLL TAX', 'Gusto', 'Payroll tax', -137500, 'posted', 'PAY-2026-10-31'),
  (2, '2026-11-13', 'TRANSFER FROM OPERATING', 'Operating', 'Transfer', 1864000, 'posted', 'XFER-PAY-1113'),
  (2, '2026-11-15', 'GUSTO PAYROLL WAGES', 'Gusto', 'Payroll', -1712200, 'posted', 'PAY-2026-11-15'),
  (2, '2026-11-15', 'GUSTO PAYROLL TAX', 'Gusto', 'Payroll tax', -151800, 'posted', 'PAY-2026-11-15'),
  (2, '2026-11-27', 'TRANSFER FROM OPERATING', 'Operating', 'Transfer', 1864000, 'posted', 'XFER-PAY-1127'),
  (2, '2026-11-30', 'GUSTO PAYROLL WAGES', 'Gusto', 'Payroll', -1709400, 'posted', 'PAY-2026-11-30'),
  (2, '2026-11-30', 'GUSTO PAYROLL TAX', 'Gusto', 'Payroll tax', -154600, 'posted', 'PAY-2026-11-30'),

  (3, '2026-10-01', 'OPENING BALANCE', 'Harborlight Bank', 'Opening balance', 1240000, 'posted', 'OPEN-2026-10'),
  (3, '2026-10-31', 'TRANSFER FROM OPERATING', 'Operating', 'Transfer', 450000, 'posted', 'XFER-TAX-1031'),
  (3, '2026-11-30', 'TRANSFER FROM OPERATING', 'Operating', 'Transfer', 380000, 'posted', 'XFER-TAX-1130'),
  (3, '2026-12-01', 'INTEREST PAYMENT', 'Harborlight Bank', 'Interest', 1186, 'posted', NULL),

  (4, '2026-10-18', 'DELTA AIR LINES', 'Delta Air Lines', 'Travel', -42860, 'posted', NULL),
  (4, '2026-10-21', 'UBER TRIP', 'Uber', 'Travel', -2460, 'posted', NULL),
  (4, '2026-11-02', 'PAPER SOURCE', 'Paper Source', 'Supplies', -6420, 'posted', NULL),
  (4, '2026-11-09', 'BALLARD PRINT CO', 'Ballard Print Co.', 'Supplies', -18900, 'posted', NULL),
  (4, '2026-11-11', 'CAFE PRESSE', 'Cafe Presse', 'Meals', -4280, 'posted', NULL),
  (4, '2026-11-19', 'AMAZON WEB SERVICES', 'Amazon Web Services', 'Software', -6344, 'posted', NULL),
  (4, '2026-11-22', 'ALASKA AIRLINES', 'Alaska Airlines', 'Travel', -31200, 'posted', NULL),
  (4, '2026-12-03', 'PAYMENT FROM OPERATING', 'Operating', 'Card payment', 112464, 'posted', 'CARD-1203'),
  (4, '2026-12-06', 'APPLE STORE MAC MINI', 'Apple', 'Equipment', -129900, 'posted', NULL),
  (4, '2026-12-08', 'LYFT RIDE', 'Lyft', 'Travel', -1840, 'pending', NULL);

INSERT INTO wire_requests (
  from_account_id,
  beneficiary_name,
  beneficiary_bank,
  beneficiary_account_last4,
  beneficiary_routing_last4,
  amount_cents,
  currency,
  memo,
  status,
  requested_by,
  requested_at,
  decided_at,
  provider_reference
) VALUES
  (
    1,
    'Mara Ellison',
    'First Federal Credit Union',
    '3310',
    '0210',
    240000,
    'USD',
    'November packaging illustrations, PO-81',
    'sent',
    'Priya Shah',
    '2026-11-04T15:10:00Z',
    '2026-11-05T18:02:00Z',
    'HLP-W-1'
  ),
  (
    1,
    'Brightline Exhibits',
    'KeyBank',
    '5521',
    '8803',
    950000,
    'USD',
    'Trade-show booth. Rejected: invoice was not attached.',
    'rejected',
    'Jonah Hale',
    '2026-10-21T11:22:00Z',
    '2026-10-22T09:15:00Z',
    NULL
  ),
  (
    1,
    'Heliograph Type Foundry',
    'Bank of America',
    '4419',
    '0951',
    180000,
    'USD',
    'Custom wordmark license',
    'approved',
    'Priya Shah',
    '2026-12-06T19:12:00Z',
    '2026-12-07T16:48:00Z',
    NULL
  ),
  (
    1,
    'Cedar Mill Photography',
    'Umpqua Bank',
    '7742',
    '4418',
    320000,
    'USD',
    'December product photography retainer',
    'pending_approval',
    'Jonah Hale',
    '2026-12-08T17:40:00Z',
    NULL,
    NULL
  ),
  (
    1,
    'Letterpress West',
    'Columbia Bank',
    '9088',
    '1204',
    125000,
    'USD',
    'Paper stock deposit for the spring lookbook',
    'draft',
    'Jonah Hale',
    '2026-12-09T14:05:00Z',
    NULL,
    NULL
  );

UPDATE accounts
SET
  state = 'frozen',
  flagged = 1,
  flag_reason = 'Payroll file from Gusto did not match the November headcount.'
WHERE id = 2;

UPDATE accounts
SET
  flagged = 1,
  flag_reason = 'December card charges include a large equipment purchase pending a receipt.'
WHERE id = 4;

INSERT INTO check_requests (
  from_account_id,
  payee_name,
  payee_address,
  amount_cents,
  currency,
  memo,
  status,
  requested_by,
  requested_at,
  decided_at
) VALUES
  (
    1,
    'Ballard Print Co.',
    '5410 20th Ave NW, Seattle, WA 98107',
    42000,
    'USD',
    'Lookbook print run, invoice 8841',
    'approved',
    'Priya Shah',
    '2026-12-04T16:20:00Z',
    '2026-12-05T11:05:00Z'
  ),
  (
    1,
    'Northwind Paper Co.',
    '88 S Industrial Way, Tukwila, WA 98188',
    86000,
    'USD',
    'Spring text paper, PO-90',
    'pending_approval',
    'Jonah Hale',
    '2026-12-07T18:12:00Z',
    NULL
  ),
  (
    1,
    'Fieldnote Holiday Cards',
    '1201 E Pike St, Seattle, WA 98122',
    24000,
    'USD',
    'Staff holiday cards',
    'draft',
    'Jonah Hale',
    '2026-12-09T15:40:00Z',
    NULL
  ),
  (
    1,
    'Brightline Exhibits',
    '400 Pine St, Seattle, WA 98101',
    150000,
    'USD',
    'Booth deposit. Rejected: duplicate of the wire request.',
    'rejected',
    'Jonah Hale',
    '2026-10-21T12:00:00Z',
    '2026-10-22T09:20:00Z'
  );

COMMIT;
