export const TRANSLATIONS = {
  en: {
    brand: {
      kicker: 'RUET CSE Fest 2K27 · Byte City',
      title: 'NIGHT WATCH',
      sub: 'Real-Time Fraud Rule Engine & Risk Desk'
    },
    nav: {
      sessions: 'Live Nights & Ledger',
      rulesets: 'Ruleset Studio',
      scenarios: 'Night 0 & Scenarios',
      sandbox: 'Raw /decide Sandbox'
    },
    status: {
      online: 'Engine Online',
      offline: 'Engine Offline',
      syncing: 'Syncing...',
      refresh: 'Refresh',
      connectUrl: 'Backend URL',
      save: 'Connect',
      howToUse: 'How to Use'
    },
    guide: {
      title: 'Quick Guide — How to Use Night Watch',
      close: 'Hide',
      steps: [
        {
          num: 'Step 1 · Night 0 Test',
          title: 'Verify Night 0 (P-03)',
          desc: 'Open "Night 0 & Scenarios" and click "Load & Run Night 0 (P-03)" to verify out-of-order events, rules updates, and exact facts.'
        },
        {
          num: 'Step 2 · Ruleset Studio',
          title: 'Write & Compile English Rules',
          desc: 'Create or edit fraud rules in plain English, click "Compile Preview" to inspect the AST, or push a live RULES_UPDATE to any session.'
        },
        {
          num: 'Step 3 · Live Nights',
          title: 'Manage Sessions & Holds',
          desc: 'Start a night in "Live Nights & Ledger", send transactions, watch balances update, and resolve open holds as LEGIT or FRAUD.'
        },
        {
          num: 'Step 4 · API Sandbox',
          title: 'Test Raw POST /decide',
          desc: 'Use "Raw /decide Sandbox" to send any raw JSON event directly to the engine and inspect HTTP 200, 400, 409, or 422 responses.'
        }
      ]
    },
    tabs: {
      sessions: {
        title: 'Live Nights, Ledger & Event Pipeline',
        sub: 'Create isolated nights, inspect real-time balances, resolve analyst holds, and trace the 7-step decision pipeline.'
      },
      rulesets: {
        title: 'Ruleset Studio & Natural-English Compiler',
        sub: 'Author, edit, compile-check, and deploy Rule Language §1.7 fraud rulesets live.'
      },
      scenarios: {
        title: 'Night 0 (P-03) & Scenario Evaluator',
        sub: 'Replay Night_Watch_Night_0.json and custom test suites with out-of-order wave verification.'
      },
      sandbox: {
        title: 'Raw /decide Competition API Sandbox',
        sub: 'Test synchronous GET /health and POST /decide responses including 400, 409, and 422 edge cases.'
      }
    },
    kpi: {
      activeNights: 'Active / Stored Nights',
      processedEvents: 'Processed Events',
      openHolds: 'Open Analyst Holds',
      frozenAccounts: 'Frozen Accounts'
    },
    sessions: {
      startTitle: 'Start New Night Session (SESSION_START)',
      cancel: 'Cancel',
      sessionIdOpt: 'Session ID (optional auto-generated)',
      nightLabel: 'Night Label',
      holdCap: 'Hold Capacity / Hour',
      gapTimeout: 'Gap Timeout (ms)',
      initialRuleset: 'Initial Ruleset',
      emptyDefault: 'Empty (Default Only)',
      openingAccounts: 'Opening Accounts JSON',
      startHint: 'Creates an isolated Night Watch state machine with opening ledger balances.',
      createStartBtn: 'Create & Start Night',
      listTitle: 'Night Sessions',
      newNight: 'New Night',
      noSessions: 'No sessions yet. Click New Night or run Night 0 to inspect live traffic.',
      rulesLabel: 'Rules',
      acctsLabel: 'accts',
      editRulesUpdate: 'Edit / Rules Update',
      delete: 'Delete',
      deleteConfirm: 'Delete session "{id}" and its ledger history?',
      labelField: 'Label',
      notesField: 'Analyst Notes',
      pushLiveRules: 'Push Live RULES_UPDATE (optional)',
      keepCurrent: '-- Keep current ({version}) --',
      updateHint: 'Updates metadata and optionally injects a live RULES_UPDATE event.',
      saveChanges: 'Save Changes',
      accountLedger: 'Account Ledger',
      accountCol: 'Account',
      customerCol: 'Customer',
      availableCol: 'Available',
      statusCol: 'Status',
      frozen: 'FROZEN',
      active: 'ACTIVE',
      holdsTitle: 'Analyst Holds & Confirmed Fraudsters',
      noHolds: 'No holds recorded yet.',
      legitBtn: 'LEGIT',
      fraudBtn: 'FRAUD',
      confirmedFraudPayees: 'Confirmed Fraud Payees:',
      dispatchTitle: 'Dispatch Live Event to {id}',
      presetPrefix: 'Preset:',
      dispatchHint: 'Auto-assigns next seq (#{seq}) and Dhaka timestamp if omitted.',
      sendEvent: 'Send Event',
      timelineTitle: 'Event Decision Timeline',
      activeRuleset: 'Active Ruleset:',
      seqCol: 'Seq',
      typeCol: 'Type',
      decisionCol: 'Decision',
      reasonsCol: 'Reasons / Matched Rules',
      balanceAfterCol: 'Balance After',
      factsCol: 'Computed Facts & Explanation',
      selectPrompt: 'Select or create a Night session on the left to inspect its accounts, holds, and decision pipeline.'
    },
    rulesets: {
      savedTitle: 'Saved Rulesets',
      newBtn: 'New Ruleset',
      rulesCount: 'rules',
      createTitle: 'Create New Ruleset',
      editTitle: 'Edit Ruleset:',
      keywordTableBtn: 'Keyword Table',
      compilePreviewBtn: 'Compile Preview',
      createSaveBtn: 'Create Ruleset',
      updateSaveBtn: 'Save Update',
      deleteBtn: 'Delete',
      deleteConfirm: 'Delete this saved ruleset?',
      nameLabel: 'Ruleset Name',
      versionLabel: 'Version String',
      defaultDecisionLabel: 'Default Decision',
      defaultReasonLabel: 'Default Reason',
      descLabel: 'Description',
      spokenRulesHeading: 'Spoken English Rules',
      addRuleBtn: 'Add Rule',
      ruleIdLabel: 'Rule ID',
      priorityLabel: 'Priority (lower first)',
      enabledLabel: 'Enabled',
      enabledTrue: 'true (active)',
      enabledFalse: 'false (skipped)',
      removeRuleBtn: 'Remove Rule',
      ruleTextLabel: 'Natural English Text (§1.7)',
      pushTargetLabel: 'Push live as RULES_UPDATE to:',
      pushBtn: 'Push Live Update',
      compiledAstTitle: 'Compiled Rule AST Output',
      compileFailedTitle: '422 COMPILATION_FAILED',
      trackedFacts: 'tracked facts',
      keywordRefTitle: 'Night Watch §2 Keyword Table Reference',
      filterKeywords: 'Filter keywords...',
      builtinFacts: 'Built-in Facts',
      features: 'Features',
      eventFields: 'Event Fields'
    },
    scenarios: {
      bannerTitle: 'Night_Watch_Night_0.json & Scenario Evaluation Suite',
      bannerSub: 'Replay delivery waves (including out-of-order blocks), verify field-by-field responses, and inspect rule facts.',
      runNight0Btn: 'Load & Run Night 0 (P-03)',
      runningBtn: 'Running...',
      listTitle: 'Test Scenarios',
      newScenarioBtn: 'New Scenario',
      notRun: 'NOT RUN',
      deliveriesCount: 'deliveries',
      createTitle: 'Create New Scenario',
      editTitle: 'Edit Scenario:',
      cancel: 'Cancel',
      saveScenario: 'Save Scenario',
      nameLabel: 'Name',
      nightCodeLabel: 'Night Code',
      pathLabel: 'Path',
      descLabel: 'Description',
      wavesJsonLabel: 'Waves JSON',
      deliveriesJsonLabel: 'Deliveries JSON',
      runScenarioBtn: 'Run Scenario',
      editJsonBtn: 'Edit JSON',
      deleteBtn: 'Delete',
      deleteConfirm: 'Delete this scenario?',
      deliveriesLabel: 'Deliveries:',
      wavesLabel: 'Waves:',
      sequential: 'sequential',
      savedRefLabel: 'Saved Reference:',
      reportTitle: 'Evaluation Report —',
      allChecksPassed: 'ALL {passed}/{total} CHECKS PASSED',
      checksPassed: '{passed}/{total} PASSED',
      deliveryCol: 'Delivery #',
      seqCol: 'Seq',
      waveCol: 'Wave',
      typeCol: 'Event Type',
      actualCol: 'Actual Decision',
      checksCol: 'Checks',
      inspectCol: 'Inspect',
      detailsBtn: 'Details',
      hideBtn: 'Hide',
      fieldChecksTitle: 'Field-by-Field Checks',
      fieldCol: 'Field',
      expectedCol: 'Expected',
      actualValCol: 'Actual',
      resultCol: 'Result',
      actualJsonTitle: 'Actual Response JSON'
    },
    sandbox: {
      requestTitle: 'POST /decide Raw Payload',
      hint: 'Hits the exact competition endpoint POST /decide directly.',
      executeBtn: 'Execute POST /decide',
      sendingBtn: 'Sending...',
      responseTitle: 'HTTP Response',
      emptyPrompt: 'Send any event payload (valid, out-of-order, duplicate, 400 error, or 422 compilation error) to inspect the raw synchronous response.'
    }
  },
  bn: {
    brand: {
      kicker: 'RUET CSE Fest 2K27 · বাইট সিটি',
      title: 'নাইট ওয়াচ',
      sub: 'রিয়েল-টাইম জালিয়াতি প্রতিরোধ ও রুল ইঞ্জিন'
    },
    nav: {
      sessions: 'লাইভ নাইট ও লেজার',
      rulesets: 'রুলসেট স্টুডিও',
      scenarios: 'নাইট ০ ও সিনারিও',
      sandbox: 'র /decide স্যান্ডবক্স'
    },
    status: {
      online: 'ইঞ্জিন সচল',
      offline: 'ইঞ্জিন অফলাইন',
      syncing: 'সিঙ্ক হচ্ছে...',
      refresh: 'রিফ্রেশ',
      connectUrl: 'ব্যাকএন্ড URL',
      save: 'সংযোগ দিন',
      howToUse: 'ব্যবহারবিধি'
    },
    guide: {
      title: 'সহজ ব্যবহারবিধি — নাইট ওয়াচ কীভাবে ব্যবহার করবেন',
      close: 'বন্ধ করুন',
      steps: [
        {
          num: 'ধাপ ১ · নাইট ০ যাচাই',
          title: 'Night 0 (P-03) রান করুন',
          desc: '"নাইট ০ ও সিনারিও" ট্যাবে গিয়ে "নাইট ০ (P-03) চালান ও যাচাই করুন" বাটনে ক্লিক করে সব ফলাফল মিলিয়ে দেখুন।'
        },
        {
          num: 'ধাপ ২ · রুলসেট স্টুডিও',
          title: 'ইংরেজি রুল তৈরি ও কম্পাইল',
          desc: '"রুলসেট স্টুডিও"-তে ইংরেজিতে ফ্রড রুল লিখুন বা এডিট করুন, "কম্পাইল প্রিভিউ" দেখুন এবং লাইভ সেশনে পুশ করুন।'
        },
        {
          num: 'ধাপ ৩ · লাইভ নাইটস',
          title: 'সেশন, ব্যালেন্স ও হোল্ড',
          desc: '"লাইভ নাইট ও লেজার"-এ নতুন সেশন চালু করুন, ট্রানজ্যাকশন পাঠান এবং হোল্ড হলে LEGIT বা FRAUD সিদ্ধান্ত দিন।'
        },
        {
          num: 'ধাপ ৪ · এপিআই স্যান্ডবক্স',
          title: 'সরাসরি POST /decide পরীক্ষা',
          desc: '"র /decide স্যান্ডবক্স"-এ যেকোনো JSON ইভেন্ট সরাসরি পাঠিয়ে HTTP 200, 400, 409 বা 422 রেসপন্স দেখুন।'
        }
      ]
    },
    tabs: {
      sessions: {
        title: 'লাইভ নাইট, লেজার ও ডিসিশন পাইপলাইন',
        sub: 'আলাদা নাইট সেশন তৈরি করুন, ব্যালেন্স দেখুন, অ্যানালিস্ট হোল্ড সমাধান করুন এবং ৭-ধাপের সিদ্ধান্ত যাচাই করুন।'
      },
      rulesets: {
        title: 'রুলসেট স্টুডিও ও ন্যাচারাল-ইংলিশ কম্পাইলার',
        sub: 'Rule Language §1.7 অনুযায়ী ইংরেজি রুল তৈরি, সম্পাদনা, কম্পাইল-পরীক্ষা এবং লাইভ আপডেট করুন।'
      },
      scenarios: {
        title: 'নাইট ০ (P-03) ও সিনারিও ইভালুয়েটর',
        sub: 'Night_Watch_Night_0.json এবং কাস্টম সিনারিও আউট-অফ-অর্ডার ওয়েভসহ চালিয়ে প্রতিটি ফিল্ড যাচাই করুন।'
      },
      sandbox: {
        title: 'র /decide এপিআই স্যান্ডবক্স',
        sub: 'GET /health এবং POST /decide সরাসরি পরীক্ষা করুন (400, 409 ও 422 এরর কেসসহ)।'
      }
    },
    kpi: {
      activeNights: 'সক্রিয় / সংরক্ষিত নাইট',
      processedEvents: 'প্রক্রিয়াজাত ইভেন্ট',
      openHolds: 'বিচারাধীন হোল্ড',
      frozenAccounts: 'ফ্রিজ অ্যাকাউন্ট'
    },
    sessions: {
      startTitle: 'নতুন নাইট সেশন শুরু করুন (SESSION_START)',
      cancel: 'বাতিল',
      sessionIdOpt: 'সেশন আইডি (খালি রাখলে স্বয়ংক্রিয়)',
      nightLabel: 'নাইটের নাম',
      holdCap: 'প্রতি ঘণ্টায় হোল্ড ক্ষমতা',
      gapTimeout: 'গ্যাপ টাইমআউট (ms)',
      initialRuleset: 'প্রাথমিক রুলসেট',
      emptyDefault: 'খালি (শুধু ডিফল্ট)',
      openingAccounts: 'প্রাথমিক অ্যাকাউন্ট তালিকা (JSON)',
      startHint: 'প্রাথমিক ব্যালেন্সসহ একটি সম্পূর্ণ বিচ্ছিন্ন নাইট ওয়াচ স্টেট মেশিন তৈরি করে।',
      createStartBtn: 'তৈরি ও শুরু করুন',
      listTitle: 'নাইট সেশনসমূহ',
      newNight: 'নতুন নাইট',
      noSessions: 'কোনো সেশন নেই। নতুন নাইট তৈরি করুন বা নাইট ০ চালিয়ে দেখুন।',
      rulesLabel: 'রুলস',
      acctsLabel: 'অ্যাকাউন্ট',
      editRulesUpdate: 'সম্পাদনা / রুল আপডেট',
      delete: 'মুছুন',
      deleteConfirm: '"{id}" সেশন এবং এর সব লেজার তথ্য মুছে ফেলবেন?',
      labelField: 'নাম/লেবেল',
      notesField: 'অ্যানালিস্ট নোট',
      pushLiveRules: 'লাইভ RULES_UPDATE পাঠান (ঐচ্ছিক)',
      keepCurrent: '-- বর্তমান রাখুন ({version}) --',
      updateHint: 'সেশনের তথ্য হালনাগাদ করে এবং চাইলে নতুন লাইভ RULES_UPDATE ইভেন্ট প্রয়োগ করে।',
      saveChanges: 'পরিবর্তন সংরক্ষণ',
      accountLedger: 'অ্যাকাউন্ট লেজার',
      accountCol: 'অ্যাকাউন্ট',
      customerCol: 'গ্রাহক',
      availableCol: 'উপলব্ধ ব্যালেন্স',
      statusCol: 'অবস্থা',
      frozen: 'ফ্রিজ',
      active: 'সক্রিয়',
      holdsTitle: 'অ্যানালিস্ট হোল্ড ও শনাক্তকৃত প্রতারক',
      noHolds: 'এখনও কোনো হোল্ড নেই।',
      legitBtn: 'বৈধ (LEGIT)',
      fraudBtn: 'প্রতারণা (FRAUD)',
      confirmedFraudPayees: 'নিশ্চিত প্রতারক প্রাপক:',
      dispatchTitle: '{id}-এ লাইভ ইভেন্ট পাঠান',
      presetPrefix: 'প্রিসেট:',
      dispatchHint: 'বাদ দিলে স্বয়ংক্রিয়ভাবে পরবর্তী seq (#{seq}) ও ঢাকা সময় যুক্ত হবে।',
      sendEvent: 'ইভেন্ট পাঠান',
      timelineTitle: 'ইভেন্ট সিদ্ধান্তের টাইমলাইন',
      activeRuleset: 'সক্রিয় রুলসেট:',
      seqCol: 'ক্রম',
      typeCol: 'ধরন',
      decisionCol: 'সিদ্ধান্ত',
      reasonsCol: 'কারণ / ম্যাচড রুলস',
      balanceAfterCol: 'পরবর্তী ব্যালেন্স',
      factsCol: 'হিসাবকৃত ফ্যাক্টস ও ব্যাখ্যা',
      selectPrompt: 'বাম দিক থেকে একটি নাইট সেশন নির্বাচন বা তৈরি করে অ্যাকাউন্ট ও সিদ্ধান্ত পাইপলাইন দেখুন।'
    },
    rulesets: {
      savedTitle: 'সংরক্ষিত রুলসেট',
      newBtn: 'নতুন রুলসেট',
      rulesCount: 'টি রুল',
      createTitle: 'নতুন রুলসেট তৈরি করুন',
      editTitle: 'রুলসেট সম্পাদনা:',
      keywordTableBtn: 'কিওয়ার্ড তালিকা',
      compilePreviewBtn: 'কম্পাইল প্রিভিউ',
      createSaveBtn: 'রুলসেট তৈরি করুন',
      updateSaveBtn: 'আপডেট সংরক্ষণ',
      deleteBtn: 'মুছুন',
      deleteConfirm: 'এই সংরক্ষিত রুলসেটটি মুছে ফেলবেন?',
      nameLabel: 'রুলসেটের নাম',
      versionLabel: 'ভার্সন কোড',
      defaultDecisionLabel: 'ডিফল্ট সিদ্ধান্ত',
      defaultReasonLabel: 'ডিফল্ট কারণ',
      descLabel: 'বিবরণ',
      spokenRulesHeading: 'ইংরেজি কথ্য রুলসমূহ',
      addRuleBtn: 'রুল যোগ করুন',
      ruleIdLabel: 'রুল আইডি',
      priorityLabel: 'অগ্রাধিকার (কম আগে)',
      enabledLabel: 'সক্রিয় অবস্থা',
      enabledTrue: 'true (সক্রিয়)',
      enabledFalse: 'false (বাদ)',
      removeRuleBtn: 'সরান',
      ruleTextLabel: 'ন্যাচারাল ইংরেজি টেক্সট (§1.7)',
      pushTargetLabel: 'লাইভ RULES_UPDATE পাঠান:',
      pushBtn: 'লাইভ আপডেট পাঠান',
      compiledAstTitle: 'কম্পাইল করা রুল AST আউটপুট',
      compileFailedTitle: '422 কম্পাইলেশন ব্যর্থ',
      trackedFacts: 'টি ফ্যাক্ট ব্যবহৃত',
      keywordRefTitle: 'নাইট ওয়াচ §2 কিওয়ার্ড রেফারেন্স',
      filterKeywords: 'কিওয়ার্ড খুঁজুন...',
      builtinFacts: 'বিল্ট-ইন ফ্যাক্টস',
      features: 'ফিচারসমূহ',
      eventFields: 'ইভেন্ট ফিল্ডস'
    },
    scenarios: {
      bannerTitle: 'Night_Watch_Night_0.json ও সিনারিও ইভালুয়েশন স্যুট',
      bannerSub: 'আউট-অফ-অর্ডার ওয়েভসহ ডেলিভারি পুনরায় চালান, প্রতিটি ফিল্ড যাচাই করুন এবং ফ্যাক্টস দেখুন।',
      runNight0Btn: 'নাইট ০ (P-03) চালান ও যাচাই করুন',
      runningBtn: 'চলছে...',
      listTitle: 'টেস্ট সিনারিওসমূহ',
      newScenarioBtn: 'নতুন সিনারিও',
      notRun: 'চালানো হয়নি',
      deliveriesCount: 'টি ডেলিভারি',
      createTitle: 'নতুন সিনারিও তৈরি করুন',
      editTitle: 'সিনারিও সম্পাদনা:',
      cancel: 'বাতিল',
      saveScenario: 'সিনারিও সংরক্ষণ',
      nameLabel: 'নাম',
      nightCodeLabel: 'নাইট কোড',
      pathLabel: 'পাথ',
      descLabel: 'বিবরণ',
      wavesJsonLabel: 'ওয়েভস JSON',
      deliveriesJsonLabel: 'ডেলিভারিস JSON',
      runScenarioBtn: 'সিনারিও চালান',
      editJsonBtn: 'JSON সম্পাদনা',
      deleteBtn: 'মুছুন',
      deleteConfirm: 'এই সিনারিওটি মুছে ফেলবেন?',
      deliveriesLabel: 'ডেলিভারি:',
      wavesLabel: 'ওয়েভস:',
      sequential: 'ক্রমবদ্ধ',
      savedRefLabel: 'সংরক্ষিত রেফারেন্স:',
      reportTitle: 'মূল্যায়ন প্রতিবেদন —',
      allChecksPassed: 'সব {passed}/{total} টি চেক পাস করেছে',
      checksPassed: '{passed}/{total} পাস',
      deliveryCol: 'ডেলিভারি #',
      seqCol: 'ক্রম',
      waveCol: 'ওয়েভ',
      typeCol: 'ইভেন্ট ধরন',
      actualCol: 'সিদ্ধান্ত',
      checksCol: 'চেক',
      inspectCol: 'বিস্তারিত',
      detailsBtn: 'দেখুন',
      hideBtn: 'লুকান',
      fieldChecksTitle: 'ফিল্ড-বাই-ফিল্ড যাচাই',
      fieldCol: 'ফিল্ড',
      expectedCol: 'প্রত্যাশিত',
      actualValCol: 'প্রাপ্ত',
      resultCol: 'ফলাফল',
      actualJsonTitle: 'প্রাপ্ত রেসপন্স JSON'
    },
    sandbox: {
      requestTitle: 'POST /decide র পেলোড',
      hint: 'সরাসরি প্রতিযোগিতার মূল এন্ডপয়েন্ট POST /decide-এ রিকোয়েস্ট পাঠায়।',
      executeBtn: 'POST /decide পাঠান',
      sendingBtn: 'পাঠানো হচ্ছে...',
      responseTitle: 'HTTP রেসপন্স',
      emptyPrompt: 'সিঙ্ক্রোনাস রেসপন্স দেখতে যেকোনো বৈধ, আউট-অফ-অর্ডার, ডুপ্লিকেট বা 400/422 পেলোড পাঠান।'
    }
  }
};

export function interpolate(str, vars = {}) {
  if (typeof str !== 'string') return '';
  return str.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}
