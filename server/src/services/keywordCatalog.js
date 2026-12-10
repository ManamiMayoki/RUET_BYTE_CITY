const EVENT_TYPES = [
  'SESSION_START',
  'SESSION_END',
  'RULES_UPDATE',
  'LOGIN',
  'DEVICE_CHANGE',
  'SIM_SWAP',
  'PASSWORD_RESET',
  'BENEFICIARY_ADD',
  'TRANSFER',
  'MFS_CASHOUT',
  'CARD_TXN',
  'BILL_PAY',
  'SALARY_CREDIT',
  'REMITTANCE_IN',
  'ANALYST_VERDICT'
];

const RULE_EVENT_TYPES = [
  'LOGIN',
  'DEVICE_CHANGE',
  'SIM_SWAP',
  'PASSWORD_RESET',
  'BENEFICIARY_ADD',
  'TRANSFER',
  'MFS_CASHOUT',
  'CARD_TXN',
  'BILL_PAY',
  'SALARY_CREDIT',
  'REMITTANCE_IN',
  'ANALYST_VERDICT'
];

const MONEY_IN_TYPES = new Set(['SALARY_CREDIT', 'REMITTANCE_IN']);
const MONEY_OUT_TYPES = new Set(['TRANSFER', 'MFS_CASHOUT', 'CARD_TXN', 'BILL_PAY']);
const MONEY_TYPES = new Set([...MONEY_IN_TYPES, ...MONEY_OUT_TYPES]);

const VALID_RAILS = new Set(['NPSB', 'BEFTN', 'RTGS', 'INTERNAL']);
const VALID_SEGMENTS = new Set(['STUDENT', 'SALARIED', 'BUSINESS', 'ELDERLY', 'EXPAT_FAMILY', 'GENERAL']);
const VALID_AGE_BANDS = new Set(['18-25', '26-35', '36-45', '46-59', '60+']);
const VALID_ENTRY_MODES = new Set(['ONLINE', 'POS']);
const VALID_VERDICTS = new Set(['FRAUD', 'LEGIT']);
const VALID_DECISIONS = new Set(['APPROVE', 'HOLD', 'DECLINE']);
const VALID_REASONS = new Set([
  'ACCOUNT_TAKEOVER',
  'MULE_ACTIVITY',
  'SOCIAL_ENGINEERING_SCAM',
  'CARD_TESTING',
  'DORMANT_REACTIVATION',
  'NONE'
]);

const EVENT_FIELDS = [
  'event.type',
  'event.amount',
  'event.account_id',
  'event.customer.id',
  'event.customer.segment',
  'event.customer.age_band',
  'event.customer.account_age_days',
  'event.customer.last_active_days',
  'event.customer.avg_monthly_out',
  'event.customer.home_geo',
  'event.geo',
  'event.device_id',
  'event.rail',
  'event.memo',
  'event.counterparty.account_id',
  'event.counterparty.bank',
  'event.counterparty.name',
  'event.counterparty.first_seen',
  'event.agent_id',
  'event.card_id',
  'event.merchant.id',
  'event.merchant.category',
  'event.merchant.country',
  'event.entry_mode',
  'event.biller_category',
  'event.source',
  'event.source_country',
  'event.success',
  'event.old_device_id',
  'event.new_device_id',
  'event.method',
  'event.beneficiary.account_id',
  'event.beneficiary.bank',
  'event.beneficiary.name',
  'event.ref_seq',
  'event.verdict'
];

const BUILTIN_FACTS = [
  'account.balance',
  'txn.hour',
  'txn.geo_is_home',
  'txn.amount_pct_of_monthly_avg',
  'counterparty.is_new',
  'counterparty.first_seen_days',
  'counterparty.confirmed_fraud',
  'counterparty.mins_since_beneficiary_add'
];

const FEATURES = [
  'f.agents_90m',
  'f.bills_20m',
  'f.card_30m',
  'f.card_cnt_5m',
  'f.card_count_10m',
  'f.card_max_120m',
  'f.card_max_30m',
  'f.card_txn_15m',
  'f.cash_count_60m',
  'f.cash_max_45m',
  'f.cashouts_10m',
  'f.cp_senders_30m',
  'f.cust_amt_60m',
  'f.dev_big_60m',
  'f.dev_fail_30m',
  'f.dev_people_60m',
  'f.devices_60m',
  'f.failed_25m',
  'f.failed_logins_20m',
  'f.failed_logins_30m',
  'f.failed_logins_45m',
  'f.failed_logins_60m',
  'f.last_memo',
  'f.last_out_memo',
  'f.last_reset_method',
  'f.mins_since_device_change',
  'f.mins_since_fail',
  'f.mins_since_login',
  'f.mins_since_out',
  'f.mins_since_reset',
  'f.mins_since_sim_swap',
  'f.new_device',
  'f.out_cnt_60m',
  'f.out_count_10m',
  'f.out_count_15m',
  'f.out_count_20m',
  'f.out_count_25m',
  'f.out_count_30m',
  'f.out_new_sum_90m',
  'f.out_sum_30m_inc',
  'f.out_sum_15m',
  'f.out_sum_30m',
  'f.out_sum_60m',
  'f.out_sum_90m',
  'f.payers_60m',
  'f.senders_15m',
  'f.senders_to_cp_60m',
  'f.small_card_10m',
  'f.tr_max_60m'
];

const EVENT_FIELD_SET = new Set(EVENT_FIELDS);
const BUILTIN_FACT_SET = new Set(BUILTIN_FACTS);
const FEATURE_SET = new Set(FEATURES);
const ALL_KNOWN_KEYWORDS = new Set([...EVENT_FIELDS, ...BUILTIN_FACTS, ...FEATURES]);

const KEYWORD_CATALOG_METADATA = {
  eventTypes: RULE_EVENT_TYPES.map((kw) => ({
    keyword: kw,
    plainName: kw.toLowerCase().replace(/_/g, ' ')
  })),
  eventFields: EVENT_FIELDS,
  builtinFacts: BUILTIN_FACTS,
  features: FEATURES,
  operators: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in', 'contains_any', 'is_missing'],
  decisions: Array.from(VALID_DECISIONS),
  reasons: Array.from(VALID_REASONS)
};

module.exports = {
  EVENT_TYPES,
  RULE_EVENT_TYPES,
  MONEY_IN_TYPES,
  MONEY_OUT_TYPES,
  MONEY_TYPES,
  VALID_RAILS,
  VALID_SEGMENTS,
  VALID_AGE_BANDS,
  VALID_ENTRY_MODES,
  VALID_VERDICTS,
  VALID_DECISIONS,
  VALID_REASONS,
  EVENT_FIELDS,
  BUILTIN_FACTS,
  FEATURES,
  EVENT_FIELD_SET,
  BUILTIN_FACT_SET,
  FEATURE_SET,
  ALL_KNOWN_KEYWORDS,
  KEYWORD_CATALOG_METADATA
};
