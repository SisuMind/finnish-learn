/* Domain layer: grouping, quiz generation, answer normalisation, schematic art.
   Framework-free classic script so index.html works from file:// as well. */
(function () {
  const FI = (window.FI = window.FI || {})

  FI.CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
  FI.isSampleLevel = level => ['B2', 'C1', 'C2'].includes(level)
  // One editorial comparison per family. Spoken examples are authored pairs,
  // never guessed by replacing letters in an arbitrary Finnish sentence.
  const usageGroups = [
  {
    "words": [
      "mennä",
      "tulla",
      "lähteä",
      "käydä"
    ],
    "tip": [
      "mennä 去，tulla 来，lähteä 强调出发。käydä 表示去一趟，地点用静态格。",
      "Mennä means go, tulla means come and lähteä focuses on leaving. Käydä describes a visit and takes a location form."
    ],
    "formal": "Minä menen kotiin.",
    "spoken": "Mä meen kotiin.",
    "meaning": [
      "我回家。",
      "I'm going home."
    ],
    "terms": [
      [
        "mennä kouluun",
        "去学校",
        "go to school"
      ],
      [
        "tulla kotiin",
        "回到家",
        "come home"
      ],
      [
        "lähteä töihin",
        "出发去上班",
        "leave for work"
      ],
      [
        "käydä kaupassa",
        "去商店一趟",
        "visit the shop"
      ],
      [
        "mennä naimisiin",
        "结婚",
        "get married"
      ]
    ]
  },
  {
    "words": [
      "koti",
      "koulu",
      "työ",
      "kauppa"
    ],
    "tip": [
      "问 missä 用所在格，问 mihin 用方向格。koti 的常用形式是 kotona 和 kotiin。",
      "Use a location form for missä and a destination form for mihin. Compare kotona with kotiin."
    ],
    "formal": "Olen kotona.",
    "spoken": "Mä oon kotona.",
    "meaning": [
      "我在家。",
      "I'm at home."
    ],
    "terms": [
      [
        "olla kotona",
        "在家",
        "be at home"
      ],
      [
        "olla koulussa",
        "在学校",
        "be at school"
      ],
      [
        "olla töissä",
        "在上班",
        "be at work"
      ],
      [
        "olla kaupassa",
        "在商店",
        "be at the shop"
      ]
    ]
  },
  {
    "words": [
      "tietää",
      "tuntea",
      "osata"
    ],
    "tip": [
      "知道事实用 tietää，熟悉人用 tuntea，掌握技能用 osata 加动词原形。",
      "Use tietää for facts, tuntea for familiarity and osata with an infinitive for skills."
    ],
    "formal": "Osaatko uida?",
    "spoken": "Osaatko sä uida?",
    "meaning": [
      "你会游泳吗？",
      "Can you swim?"
    ],
    "terms": [
      [
        "tietää vastaus",
        "知道答案",
        "know the answer"
      ],
      [
        "tuntea naapuri",
        "认识邻居",
        "know the neighbour"
      ],
      [
        "osata ajaa",
        "会开车",
        "know how to drive"
      ]
    ]
  },
  {
    "words": [
      "pitää",
      "tykätä"
    ],
    "tip": [
      "表示喜欢时，两个动词都可以接以 -sta 或 -stä 结尾的出格形式。",
      "Both verbs can express liking with the elative ending -sta or -stä."
    ],
    "formal": "Pidän kahvista.",
    "spoken": "Mä tykkään kahvista.",
    "meaning": [
      "我喜欢咖啡。",
      "I like coffee."
    ],
    "terms": [
      [
        "pitää musiikista",
        "喜欢音乐",
        "like music"
      ],
      [
        "tykätä tästä",
        "喜欢这个",
        "like this"
      ]
    ]
  },
  {
    "words": [
      "nähdä",
      "katsoa"
    ],
    "tip": [
      "nähdä 强调看见，katsoa 强调把目光投向某处。",
      "Nähdä means to see. Katsoa describes looking or watching."
    ],
    "formal": "Näetkö minut?",
    "spoken": "Näätkö sä mut?",
    "meaning": [
      "你看得见我吗？",
      "Can you see me?"
    ],
    "terms": [
      [
        "nähdä unta",
        "做梦",
        "dream"
      ],
      [
        "katsoa televisiota",
        "看电视",
        "watch TV"
      ]
    ]
  },
  {
    "words": [
      "kuulla",
      "kuunnella"
    ],
    "tip": [
      "kuulla 是听见，kuunnella 是主动听。持续听音乐时用部分格。",
      "Kuulla means hear. Kuunnella means listen. Use the partitive for ongoing listening."
    ],
    "formal": "Kuuletko minut?",
    "spoken": "Kuuletko sä mut?",
    "meaning": [
      "你听得见我吗？",
      "Can you hear me?"
    ],
    "terms": [
      [
        "kuulla ääni",
        "听见声音",
        "hear a sound"
      ],
      [
        "kuunnella musiikkia",
        "听音乐",
        "listen to music"
      ]
    ]
  },
  {
    "words": [
      "oppia",
      "opiskella",
      "opettaa"
    ],
    "tip": [
      "opiskella 强调学习过程，oppia 强调学会，opettaa 表示教别人。",
      "Opiskella focuses on studying, oppia on learning and opettaa on teaching."
    ],
    "formal": "Opiskelen suomea.",
    "spoken": "Mä opiskelen suomee.",
    "meaning": [
      "我在学芬兰语。",
      "I'm studying Finnish."
    ],
    "terms": [
      [
        "oppia uimaan",
        "学会游泳",
        "learn to swim"
      ],
      [
        "opiskella suomea",
        "学习芬兰语",
        "study Finnish"
      ],
      [
        "opettaa lapsia",
        "教孩子",
        "teach children"
      ]
    ]
  },
  {
    "words": [
      "haluta",
      "voida",
      "saada"
    ],
    "tip": [
      "后接动词原形。haluta 表示想做，voida 表示可以做，saada 可以表示获准。",
      "Use an infinitive for wishes, possibilities and permission respectively."
    ],
    "formal": "Voinko tulla mukaan?",
    "spoken": "Voinks mä tulla mukaan?",
    "meaning": [
      "我可以一起去吗？",
      "Can I come along?"
    ],
    "terms": [
      [
        "haluta lähteä",
        "想离开",
        "want to leave"
      ],
      [
        "voida auttaa",
        "可以帮忙",
        "be able to help"
      ],
      [
        "saada tulla",
        "获准前来",
        "be allowed to come"
      ]
    ]
  },
  {
    "words": [
      "naimisiin",
      "naimisissa"
    ],
    "tip": [
      "结婚是变化，已婚是状态。注意搭配的动词。",
      "Distinguish the change of status from the state of being married."
    ],
    "formal": "Olemme naimisissa.",
    "spoken": "Me ollaan naimisissa.",
    "meaning": [
      "我们已婚。",
      "We're married."
    ],
    "terms": [
      [
        "mennä naimisiin",
        "结婚",
        "get married"
      ],
      [
        "olla naimisissa",
        "已婚",
        "be married"
      ]
    ]
  },
  {
    "words": [
      "syödä",
      "juoda"
    ],
    "tip": [
      "部分格表示不定量。完整吃掉一个可数物品时，宾语形式会变化。",
      "The partitive expresses an unspecified amount. A whole item takes a different object form."
    ],
    "formal": "Juon vettä.",
    "spoken": "Mä juon vettä.",
    "meaning": [
      "我喝水。",
      "I'm drinking water."
    ],
    "terms": [
      [
        "syödä leipää",
        "吃些面包",
        "eat some bread"
      ],
      [
        "syödä omena",
        "吃一个苹果",
        "eat an apple"
      ],
      [
        "juoda kahvia",
        "喝咖啡",
        "drink coffee"
      ]
    ]
  },
  {
    "words": [
      "olla",
      "asua"
    ],
    "tip": [
      "临时所在用 olla，居住用 asua。城市名称有不同的地点格搭配。",
      "Olla can indicate present location. Asua means to live somewhere. City names use different local cases."
    ],
    "formal": "Asun Helsingissä.",
    "spoken": "Mä asun Helsingissä.",
    "meaning": [
      "我住在赫尔辛基。",
      "I live in Helsinki."
    ],
    "terms": [
      [
        "olla täällä",
        "在这里",
        "be here"
      ],
      [
        "asua Tampereella",
        "住在坦佩雷",
        "live in Tampere"
      ]
    ]
  },
  {
    "words": [
      "ostaa",
      "maksaa"
    ],
    "tip": [
      "问价格时物品作主语。说付款方式时常用 -lla 或 -llä。",
      "The item is the subject in a price question. Payment methods often take -lla or -llä."
    ],
    "formal": "Paljonko tämä maksaa?",
    "spoken": "Paljonks tää maksaa?",
    "meaning": [
      "这个多少钱？",
      "How much is this?"
    ],
    "terms": [
      [
        "ostaa lippu",
        "买票",
        "buy a ticket"
      ],
      [
        "maksaa kortilla",
        "刷卡付款",
        "pay by card"
      ]
    ]
  }
]
  const usageIndex = new Map(usageGroups.flatMap(group => group.words.map(word => [word, group])))
  FI.usage = lemma => usageIndex.get(lemma)
  FI.GROUP_SIZE = 5
  FI.DAILY_GOALS = [1, 2, 3]

  /* ── practice mode registry ──────────────────────────────────
     Word groups run all six rounds; sentence groups skip the word-only
     rounds. "拼写" was removed: it duplicated the letter-slot cloze.

     IMPORTANT: this array IS the fixed, easy-to-hard teaching order. The
     rounds build on each other — recognise a meaning, then recognise the
     sound, then recall the word, then pair it, then spell part of it, then
     write it from dictation. DO NOT shuffle or sort it differently. A seed
     may still shuffle the five ITEMS inside a round (see shuffleItems), but
     the mode sequence is deliberately invariant for every group.          */
  FI.PRACTICE_MODES = ['choice', 'listen', 'findImage', 'match', 'cloze', 'dictation']
  FI.DEFAULT_MODES = FI.PRACTICE_MODES.slice()
  FI.SLIM_MODES = ['choice', 'listen', 'match', 'dictation']
  FI.MODE_META = {
    memorize: { short: '背词', label: '背词模式', desc: '看词形、音标、词性、单复数与释义', word: true, sentence: true },
    choice: { short: '选词', label: '选词模式', desc: '看配图与释义，从 4 个词里选择', word: true, sentence: true },
    listen: { short: '听选', label: '听选模式', desc: '听发音，从 4 张「图片 + 释义」卡里选择；不显示芬兰语单词', word: true, sentence: true },
    findImage: { short: '找图', label: '找图模式', desc: '看图或根据例句选词，可展开释义提示', word: true, sentence: false },
    match: { short: '匹配', label: '单词匹配模式', desc: '两排打乱，配对成功即消失', word: true, sentence: true },
    cloze: { short: '填空', label: '填空模式', desc: '配图 + 释义，逐字母填空：随机露出若干字母', word: true, sentence: true },
    dictation: { short: '听写', label: '听写模式', desc: '听音（正常/慢速）+ 看图，每字母一个下划线，全对才算通过', word: true, sentence: false },
    complete: { short: '完成', label: '本组完成', desc: '进度已保存到本机', word: true, sentence: true },
    result: { short: '结果', label: '本轮结果', desc: '继续下一个流程或只练错词', word: true, sentence: true },
  }
  FI.PHASE_LABEL = Object.fromEntries(Object.entries(FI.MODE_META).map(([k, v]) => [k, v.label]))
  FI.PHASES = ['memorize', ...FI.PRACTICE_MODES, 'complete']
  /* Mode labels are UI text, so they have an English variant in app/i18n.js.
     The Chinese MODE_META remains the fallback for older saves and for the
     Node domain harness, which does not load the interface dictionary. */
  FI.modeLabel = function (mode, lang) {
    return (lang === 'en' ? FI.MODE_I18N?.en?.[mode]?.label : null) ?? FI.MODE_META[mode]?.label ?? mode
  }
  FI.modeShort = function (mode, lang) {
    return (lang === 'en' ? FI.MODE_I18N?.en?.[mode]?.short : null) ?? FI.MODE_META[mode]?.short ?? mode
  }
  FI.modeDesc = function (mode, lang) {
    return (lang === 'en' ? FI.MODE_I18N?.en?.[mode]?.desc : null) ?? FI.MODE_META[mode]?.desc ?? ''
  }
  FI.modeApplies = function (mode, kind) {
    const m = FI.MODE_META[mode]
    return Boolean(m && (kind === 'word' ? m.word : m.sentence))
  }
  FI.sanitizeModes = function (list) {
    if (!Array.isArray(list)) return FI.DEFAULT_MODES.slice()
    const picked = new Set(list)
    // Normalise to the registry order, not the caller's order. An imported
    // progress file may list enabledModes in any order; difficulty order must
    // never depend on how the checkboxes happened to be saved.
    const ordered = FI.PRACTICE_MODES.filter((m) => picked.has(m))
    return ordered.length ? ordered : ['choice']
  }
  /** Build one group's stage list. The mode order is FIXED and pedagogical:
      memorize -> choice -> listen -> findImage -> match -> cloze -> dictation
      -> complete (easy to hard), with sentence groups skipping word-only
      modes. `seed` is accepted only for backwards compatibility with old
      saved sessions and is deliberately ignored: it must never reshuffle
      the stages. Only the five items inside a round are shuffled.        */
  FI.buildPipeline = function (kind, enabled, _seed) {
    const modes = FI.sanitizeModes(enabled).filter((m) => FI.modeApplies(m, kind))
    return ['memorize', ...modes, 'complete']
  }

  /* ── background music presets ────────────────────────────────
     Five gentle instrumental pieces. They contain no recordings: each is a
     small recipe that app/bgm.js renders live with the Web Audio API, so the
     site stays offline and licence-free. Every piece follows a four-bar chord
     progression, plays it as a soft arpeggio over a warm pad, and lets a sparse
     melody float on top — the kind of light music that eases fatigue.
       bpm       tempo; the bar is 4/4 and the pattern has 8 eighth-notes
       key       MIDI root of the key
       chords    four chords, each as semitone offsets from `key` (maj7 / m7 /
                 6 chords, voiced so the top notes barely move between bars)
       pattern   arpeggio per eighth note: chord-tone index, 'i+' for an
                 octave up, null for a rest
       octave    transpose applied to the arpeggio and the melody
       timbre    instrument for the arpeggio: piano | bell | kalimba
       lead      chance per bar of an extra melody note (leadTimbre)
       ring      how long a plucked note rings; gain = note level
       pad       level of the sustained chord underneath
       master    overall output; cutoff = low-pass ceiling; reverb = wet share;
                 pan = L/R width                                        */
  FI.BGM_TRACKS = [
    {
      id: 'mist', name: '薄雾',
      desc: 'C 大调毛毡钢琴分解和弦，缓慢上行再回落，像清晨薄雾一样轻柔',
      bpm: 58, key: 60,
      chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 4]],
      pattern: [0, 1, 2, 3, null, 2, 1, null],
      octave: 0, timbre: 'piano', lead: 0.22, leadTimbre: 'piano',
      ring: 3.4, gain: 0.20, pad: 0.045, master: 0.46, reverb: 0.30, pan: 0.30, cutoff: 4200,
    },
    {
      id: 'snow', name: '落雪',
      desc: '高音区八音盒般的清亮铃音，稀疏点缀，干净明亮',
      bpm: 66, key: 62,
      chords: [[0, 4, 7, 11], [-5, -1, 2, 4], [-3, 0, 4, 7], [-7, -3, 0, 4]],
      pattern: [0, null, 2, null, 3, null, 1, null],
      octave: 12, timbre: 'bell', lead: 0.40, leadTimbre: 'bell',
      ring: 2.6, gain: 0.16, pad: 0.035, master: 0.50, reverb: 0.50, pan: 0.50, cutoff: 6500,
    },
    {
      id: 'aurora', name: '极光',
      desc: '长音铺底加上缓缓浮起的长笛旋律，空间感最开阔',
      bpm: 52, key: 65,
      chords: [[0, 4, 7, 11], [-1, 2, 5, 8], [-3, 0, 4, 7], [-7, -3, 0, 4]],
      pattern: [0, null, null, 2, null, null, 1, null],
      octave: 0, timbre: 'piano', lead: 0.55, leadTimbre: 'flute',
      ring: 4.2, gain: 0.16, pad: 0.080, master: 0.42, reverb: 0.60, pan: 0.45, cutoff: 5200,
    },
    {
      id: 'lake', name: '静湖',
      desc: '低回平静的卡林巴拨音，节奏最慢，像湖面一样安稳',
      bpm: 54, key: 55,
      chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 4]],
      pattern: [0, null, 2, 1, null, 3, null, 2],
      octave: 12, timbre: 'kalimba', lead: 0.25, leadTimbre: 'kalimba',
      ring: 2.8, gain: 0.20, pad: 0.060, master: 0.46, reverb: 0.40, pan: 0.22, cutoff: 3800,
    },
    {
      id: 'forest', name: '林间',
      desc: '温暖的钢琴分解和弦配木笛旋律，像林间午后一样放松',
      bpm: 64, key: 57,
      chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 4]],
      pattern: [0, 2, 1, 3, 2, null, 1, null],
      octave: 12, timbre: 'piano', lead: 0.50, leadTimbre: 'flute',
      ring: 3.0, gain: 0.17, pad: 0.050, master: 0.45, reverb: 0.35, pan: 0.35, cutoff: 4600,
    },
  ]
  FI.DEFAULT_BGM_TRACK = 'mist'
  FI.BGM_TRACK_IDS = FI.BGM_TRACKS.map((x) => x.id)
  FI.bgmTrack = function (id) {
    return FI.BGM_TRACKS.find((x) => x.id === id) ?? FI.BGM_TRACKS[0]
  }
  FI.bgmTrackId = function (id) { return FI.bgmTrack(id).id }
  FI.bgmName = function (id, lang) {
    return (lang === 'en' ? FI.BGM_I18N?.en?.[id]?.name : null) ?? FI.bgmTrack(id).name
  }
  FI.bgmDesc = function (id, lang) {
    return (lang === 'en' ? FI.BGM_I18N?.en?.[id]?.desc : null) ?? FI.bgmTrack(id).desc
  }
  /* The learner's volume slider, 0-100. 100 keeps the level the recipes were
     tuned at, so an older save that has never seen the slider sounds exactly
     as before. The slider only ever attenuates. */
  FI.DEFAULT_BGM_VOLUME = 100
  FI.sanitizeVolume = function (v) {
    const n = Number(v)
    if (!Number.isFinite(n)) return FI.DEFAULT_BGM_VOLUME
    return Math.max(0, Math.min(100, Math.round(n)))
  }

  /* ── display preferences ──────────────────────────────────── */
  FI.READER_OPTIONS = {
    typeSize: ['18', '16', '20', '22'],
    leading: ['normal', 'tight', 'airy'],
    paper: ['auto', 'light', 'cream', 'night'],
    translations: ['tap', 'all', 'side', 'off'],
    vocabulary: ['on', 'off'],
    pictures: ['on', 'off'],
  }
  FI.READING_MODES = ['standard', 'parallel', 'spoken']
  FI.MEANING_LANGS = ['both', 'zh', 'en']
  FI.MEANING_LABEL = { both: '中英文都显示', zh: '只显示中文', en: '只显示英文' }
  /* Aurora joins the regular palettes at the last stop. System follows
     the device and is selected in Settings only. */
  FI.DENSITIES = ['standard', 'comfortable', 'compact']
  FI.THEMES = ['light', 'dark', 'cool', 'warm']
  FI.THEME_OPTIONS = [...FI.THEMES, 'system']
  FI.themeOptions = state => [ ...FI.THEME_OPTIONS,
    ...(FI.Progress.growth(state).current.level >= 5 ? ['forest'] : []),
    ...['aurora','coast','ruska'].slice(0, Math.max(0, FI.Progress.journey(state).chapters-2)),
  ]
  FI.SPLASH_MODES = ['daily', 'always', 'off']
  FI.THEME_LABEL = { light: '亮色', dark: '暗色', cool: '冷色', warm: '暖色', system: '跟随系统', aurora: '极光' }
  FI.formatMeaning = function (zh, en, lang, sep = ' / ') {
    if (lang === 'zh') return String(zh ?? '')
    if (lang === 'en') return String(en ?? '')
    return `${zh ?? ''}${sep}${en ?? ''}`
  }
  /** Every preference has a bounded, documented domain. Imported files and
      older saves are normalised through here so the UI never sees junk. */
  FI.sanitizePrefs = function (p = {}) {
    const uiLangs = FI.UI_LANGS ?? ['zh', 'en']
    return {
      ...p,
      targetLevel: FI.CEFR.includes(p.targetLevel) ? p.targetLevel : 'A1',
      dailyGoal: FI.DAILY_GOALS.includes(p.dailyGoal) ? p.dailyGoal : 1,
      targetGroupId: typeof p.targetGroupId === 'string' ? p.targetGroupId : null,
      enabledModes: FI.sanitizeModes(p.enabledModes),
      reader: Object.fromEntries(Object.entries(FI.READER_OPTIONS).map(([key, choices]) =>
        [key, choices.includes(p.reader?.[key]) ? p.reader[key] : choices[0]])),
      readingMode: FI.READING_MODES.includes(p.readingMode) ? p.readingMode : 'standard',
      meaningLang: FI.MEANING_LANGS.includes(p.meaningLang) ? p.meaningLang : 'both',
      uiLang: uiLangs.includes(p.uiLang) ? p.uiLang : 'zh',
      featured: Array.isArray(p.featured) ? [...new Set(p.featured.filter(id => typeof id === 'string' && /^[a-z][a-zA-Z0-9]{0,31}$/.test(id)))].slice(0,3) : [],
      avatar: [1,2,3,4].includes(p.avatar) ? p.avatar : 0,
      lakeCard: p.lakeCard === true,
      arcticFrame: p.arcticFrame === true,
      auroraCard: p.lakeCard !== true && p.auroraCard === true,
      density: FI.DENSITIES.includes(p.density) ? p.density : 'standard',
      theme: FI.THEME_OPTIONS.includes(p.theme) || ['aurora', 'forest', 'coast', 'ruska'].includes(p.theme) ? p.theme : 'light',
      bgm: p.bgm === true,
      bgmTrack: FI.bgmTrackId(p.bgmTrack),
      bgmVolume: FI.sanitizeVolume(p.bgmVolume),
      // Opt-out switches: anything that is not explicitly false counts as on,
      // so an older save (or an imported file) gains the new defaults.
      autoplay: p.autoplay !== false,
      // Older saves used a boolean. Preserve an explicit opt-out.
      holiday: p.holiday !== false,
      splash: FI.SPLASH_MODES.includes(p.splash) ? p.splash : p.splash === false ? 'off' : 'daily',
      sfx: p.sfx !== false,
    }
  }

  /* ── speech: an audible difference between normal and slow ──── */
  FI.SPEECH_RATE = { normal: 1, slow: 0.5 }
  /** Split a single Finnish word into rough syllables. Used ONLY for the
      slow playback text, where commas force a real pause even on TTS
      engines that clamp SpeechSynthesisUtterance.rate. */
  FI.syllabify = function (text) {
    const s = String(text ?? '').trim().toLowerCase().replace(/[^a-zäöåšž]/gi, '')
    if (!s) return [String(text ?? '')]
    const groups = s.match(/[aeiouyäöå]+|[^aeiouyäöå]+/g) ?? [s]
    const out = []
    let pending = ''
    for (const part of groups) {
      if (/[aeiouyäöå]/.test(part[0])) { out.push(pending + part); pending = '' }
      else pending = part
    }
    if (pending) {
      if (out.length) out[out.length - 1] += pending
      else out.push(pending)
    }
    return out.length ? out : [s]
  }

  /* ── deterministic randomness ─────────────────────────────── */
  FI.mulberry32 = function (seed) {
    let a = seed >>> 0
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  FI.hash = function (str) {
    let h = 2166136261
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
    return h >>> 0
  }
  FI.shuffle = function (arr, seed) {
    const rnd = FI.mulberry32(seed)
    const a = arr.slice()
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  /** Presentation order of the five items in one round. Deterministic for a
      given seed (so pause/resume and retries keep the same sequence), and
      never identical to `avoid` — the canonical order for the first round,
      the previous round's order afterwards. */
  FI.shuffleItems = function (ids, seed, avoid) {
    const list = Array.isArray(ids) ? ids.slice() : []
    if (list.length < 2) return list
    let out = FI.shuffle(list, seed >>> 0)
    if (Array.isArray(avoid) && avoid.length === out.length && out.every((x, i) => x === avoid[i])) {
      out = [...out.slice(1), out[0]]
    }
    return out
  }

  /* ── answer normalisation: NFKC → trim → lower → strip punctuation
        → diacritic tolerance (ä/ö/å etc.) ─────────────────────── */
  const DIACRITICS = {
    ä: 'a', â: 'a', á: 'a', à: 'a', å: 'a', ã: 'a',
    ö: 'o', ô: 'o', ó: 'o', ò: 'o', ø: 'o', õ: 'o',
    ü: 'u', û: 'u', ú: 'u', ù: 'u',
    ë: 'e', ê: 'e', é: 'e', è: 'e',
    ï: 'i', î: 'i', í: 'i', ì: 'i',
    š: 's', ž: 'z', č: 'c', ñ: 'n', ç: 'c',
  }
  FI.normalizeAnswer = function (input) {
    return String(input ?? '')
      .normalize('NFKC')
      .trim()
      .toLowerCase()
      .replace(/[\u2010-\u2015\u2212]/g, '-')
      .replace(/[.,;:!?…"'`´()\[\]{}\/\\]/g, '')
      .replace(/[\s\-_]/g, '')
      .replace(/[^\p{L}\p{N}]/gu, '')
      .split('').map((c) => DIACRITICS[c] ?? c).join('')
  }
  /* Dictation is deliberately stricter: every letter, including ä/ö/å,
     must be typed exactly. Only case and surrounding whitespace are folded. */
  FI.strictAnswer = function (input) {
    return String(input ?? '').normalize('NFKC').trim().toLowerCase()
  }
  // A missing accent receives cloze credit but still needs spelling feedback.
  FI.gradeSpelling = function (typed, answer, mode) {
    const exact = FI.strictAnswer(typed) === FI.strictAnswer(answer)
    const near = !exact && mode === 'cloze' && FI.normalizeAnswer(typed) === FI.normalizeAnswer(answer)
    return { correct: exact || near, near }
  }
  FI.countSyllables = function (fi) {
    const groups = String(fi).toLowerCase().match(/[aeiouyäöå]+/g)
    return groups ? groups.length : 1
  }
  FI.lettersOf = function (word) { return Array.from(String(word ?? '').normalize('NFC')) }

  /* The official Finnish alphabet. š / ž are deliberately NOT included: they
     belong to other languages and must never be offered as Finnish letters. */
  FI.FINNISH_ALPHABET = [
    'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n',
    'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z', 'å', 'ä', 'ö',
  ]
  FI.isFinnishLetter = function (ch) {
    return FI.FINNISH_ALPHABET.includes(String(ch ?? '').toLowerCase())
  }
  /* The clickable board is two rows of six. Large keys are easier to hit on a
     phone, so there are fewer of them than the old 7×2 layout. */
  FI.LETTER_KEYS = 12
  /** Distinct lowercase letters still missing from the blanks, in order of
      first appearance. `reveal` may also mark letters the learner has already
      placed, so the UI can ask which letters are still outstanding. */
  FI.neededLetters = function (letters, reveal) {
    return [...new Set(letters
      .filter((ch, i) => !reveal[i] && FI.isFinnishLetter(ch))
      .map((ch) => ch.toLowerCase()))]
  }
  /** Exactly 12 clickable Finnish letters: every distinct letter still needed
      in the blanks (as many as fit), plus deterministic distractors. Always
      unique, lowercase, and free of š / ž. Deterministic per question so
      pause/resume is stable. A rare word with more than 12 distinct missing
      letters gets the rest swapped in by the renderer as blanks are filled. */
  FI.buildLetterPool = function (letters, reveal, seed, size = FI.LETTER_KEYS) {
    const needed = FI.neededLetters(letters, reveal)
    const distractors = FI.shuffle(
      FI.FINNISH_ALPHABET.filter((ch) => !needed.includes(ch)),
      (FI.hash(seed ?? '') ^ 0x9e3779b9) >>> 0,
    )
    const pool = [...needed, ...distractors.slice(0, Math.max(0, size - needed.length))]
    return FI.shuffle(pool.slice(0, size), seed >>> 0)
  }
  /** Keep a 12-key board covering every letter still needed. When a long
      compound has more than 12 distinct missing letters, one stays off the
      board until another letter is placed; the freed key is then filled in
      place, so the rest of the board does not move. */
  FI.refillLetterPool = function (pool, letters, reveal, seed) {
    if (!Array.isArray(pool) || pool.length !== FI.LETTER_KEYS) {
      return FI.buildLetterPool(letters, reveal, seed)
    }
    const board = pool.slice()
    const needed = FI.neededLetters(letters, reveal)
    if (needed.every((ch) => board.includes(ch))) return board
    const missing = needed.filter((ch) => !board.includes(ch))
    const spare = board.map((ch, i) => ({ ch, i })).filter(({ ch }) => !needed.includes(ch))
    missing.forEach((ch, j) => { if (spare[j]) board[spare[j].i] = ch })
    return board
  }

  /* ── schematic illustrations (placeholder until real art is generated) ── */
  const B = '#185FA5', LB = '#DCEAF7', O = '#D9A86A', N = '#2C4A63', S = '#BFD8C8', W = '#FFFFFF'
  const outline = `stroke="${N}" stroke-width="2" stroke-linejoin="round"`
  const SHAPES = {
    house: `<path d="M16 47 L50 22 L84 47 Z" fill="${O}" ${outline}/><rect x="22" y="46" width="56" height="36" rx="2" fill="${LB}" ${outline}/><rect x="44" y="60" width="14" height="22" fill="${W}" ${outline}/><rect x="29" y="54" width="10" height="10" fill="${W}" ${outline}/><rect x="61" y="54" width="10" height="10" fill="${W}" ${outline}/>`,
    shop: `<rect x="20" y="40" width="60" height="42" rx="2" fill="${LB}" ${outline}/><path d="M14 40 L22 26 H78 L86 40 Z" fill="${O}" ${outline}/><path d="M32 27 L29 40 M50 27 L50 40 M68 27 L71 40" stroke="${W}" stroke-width="4"/><rect x="42" y="58" width="16" height="24" fill="${W}" ${outline}/><rect x="24" y="52" width="12" height="12" fill="${W}" ${outline}/>`,
    street: `<rect x="10" y="28" width="22" height="34" fill="${LB}" ${outline}/><rect x="68" y="22" width="22" height="40" fill="${S}" ${outline}/><rect x="0" y="62" width="100" height="24" fill="${LB}"/><path d="M0 74 H100" stroke="${W}" stroke-width="3" stroke-dasharray="10 9"/><rect x="15" y="35" width="6" height="7" fill="${W}"/><rect x="74" y="30" width="6" height="7" fill="${W}"/>`,
    book: `<path d="M50 30 C38 24 24 24 14 28 V74 C26 70 38 70 50 76 Z" fill="${LB}" ${outline}/><path d="M50 30 C62 24 76 24 86 28 V74 C74 70 62 70 50 76 Z" fill="${W}" ${outline}/><path d="M50 30 V76" ${outline}/><path d="M22 40 H42 M22 50 H42 M58 40 H78 M58 50 H78" stroke="${N}" stroke-width="1.5" opacity=".45"/>`,
    car: `<path d="M16 60 L24 42 H68 L82 60 Z" fill="${LB}" ${outline}/><rect x="12" y="58" width="76" height="16" rx="5" fill="${B}" ${outline}/><circle cx="30" cy="76" r="9" fill="${N}"/><circle cx="70" cy="76" r="9" fill="${N}"/><circle cx="30" cy="76" r="3" fill="${W}"/><circle cx="70" cy="76" r="3" fill="${W}"/><path d="M40 44 H60 V58 H34 Z" fill="${W}" ${outline}/>`,
    drop: `<path d="M50 16 C50 16 26 46 26 61 A24 24 0 0 0 74 61 C74 46 50 16 50 16 Z" fill="${LB}" ${outline}/><path d="M38 62 A13 13 0 0 0 48 74" stroke="${W}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    cup: `<path d="M26 38 H66 V62 A13 13 0 0 1 53 75 H39 A13 13 0 0 1 26 62 Z" fill="${LB}" ${outline}/><path d="M66 44 H74 A9 9 0 0 1 74 62 H66" fill="none" ${outline}/><path d="M38 26 C34 22 42 20 38 15 M52 26 C48 22 56 20 52 15" stroke="${O}" stroke-width="2.5" fill="none" stroke-linecap="round"/><rect x="20" y="76" width="54" height="4" rx="2" fill="${N}"/>`,
    carton: `<path d="M30 38 L50 20 L70 38 Z" fill="${W}" ${outline}/><rect x="30" y="38" width="40" height="44" rx="2" fill="${LB}" ${outline}/><path d="M30 38 H70 L64 30 H36 Z" fill="${S}" ${outline}/><rect x="40" y="50" width="20" height="16" rx="2" fill="${W}" ${outline}/>`,
    bread: `<ellipse cx="50" cy="56" rx="34" ry="22" fill="${O}" ${outline}/><path d="M32 44 L40 58 M46 40 L54 56 M60 42 L68 56" stroke="${W}" stroke-width="3" stroke-linecap="round"/><path d="M18 62 Q50 84 82 62" stroke="${N}" stroke-width="2" fill="none" opacity=".4"/>`,
    plate: `<circle cx="50" cy="52" r="32" fill="${W}" ${outline}/><circle cx="50" cy="52" r="23" fill="${LB}" ${outline}/><circle cx="50" cy="52" r="11" fill="${O}" ${outline}/><path d="M88 28 V76 M84 28 V52 M92 28 V52" stroke="${N}" stroke-width="2.5" stroke-linecap="round"/>`,
    school: `<rect x="18" y="40" width="64" height="42" rx="2" fill="${LB}" ${outline}/><path d="M12 40 L50 20 L88 40 Z" fill="${O}" ${outline}/><rect x="44" y="58" width="14" height="24" fill="${W}" ${outline}/><rect x="26" y="50" width="10" height="10" fill="${W}" ${outline}/><rect x="64" y="50" width="10" height="10" fill="${W}" ${outline}/><path d="M50 20 V10" ${outline}/><path d="M50 10 L66 14 L50 18 Z" fill="${B}" ${outline}/>`,
    speech: `<path d="M14 30 H58 A6 6 0 0 1 64 36 V58 A6 6 0 0 1 58 64 H34 L22 76 V64 H14 A6 6 0 0 1 8 58 V36 A6 6 0 0 1 14 30 Z" fill="${LB}" ${outline}/><path d="M50 20 H84 A6 6 0 0 1 90 26 V44 A6 6 0 0 1 84 50 H74 L66 58 V50 H50 A6 6 0 0 1 44 44" fill="${W}" ${outline}/><path d="M22 44 H50 M22 52 H42" stroke="${B}" stroke-width="2.5" stroke-linecap="round"/>`,
    arrow: `<rect x="16" y="30" width="22" height="52" rx="2" fill="${LB}" ${outline}/><circle cx="32" cy="56" r="2.5" fill="${N}"/><path d="M46 56 H84 M72 44 L84 56 L72 68" fill="none" stroke="${B}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
    heart: `<path d="M50 78 C20 58 14 42 22 32 C30 22 44 26 50 38 C56 26 70 22 78 32 C86 42 80 58 50 78 Z" fill="${O}" ${outline}/><circle cx="50" cy="22" r="4" fill="${B}"/>`,
    circle: `<circle cx="50" cy="50" r="32" fill="${LB}" ${outline}/><circle cx="50" cy="50" r="10" fill="${B}"/><path d="M50 18 V10 M50 90 V82 M18 50 H10 M90 50 H82" stroke="${O}" stroke-width="3" stroke-linecap="round"/>`,
    checklist: `<rect x="24" y="18" width="52" height="66" rx="4" fill="${W}" ${outline}/><path d="M34 36 l5 5 8 -10 M34 56 l5 5 8 -10" fill="none" stroke="${B}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M52 38 H70 M52 58 H70 M34 74 H70" stroke="${N}" stroke-width="2" stroke-linecap="round" opacity=".55"/>`,
    people: `<circle cx="34" cy="38" r="12" fill="${O}" ${outline}/><circle cx="68" cy="38" r="12" fill="${LB}" ${outline}/><path d="M14 78 C14 60 24 54 34 54 C44 54 54 60 54 78 Z" fill="${B}" ${outline}/><path d="M50 78 C50 60 58 54 68 54 C78 54 88 60 88 78 Z" fill="${S}" ${outline}/>`,
    clock: `<circle cx="50" cy="52" r="34" fill="${W}" ${outline}/><circle cx="50" cy="52" r="27" fill="${LB}"/><path d="M50 52 V32 M50 52 L66 60" stroke="${N}" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="52" r="3.5" fill="${B}"/><path d="M50 20 V14 M84 52 H90 M50 84 V90 M16 52 H10" stroke="${N}" stroke-width="2.5" stroke-linecap="round"/>`,
    briefcase: `<rect x="16" y="38" width="68" height="42" rx="4" fill="${LB}" ${outline}/><path d="M38 38 V30 A4 4 0 0 1 42 26 H58 A4 4 0 0 1 62 30 V38" fill="none" ${outline}/><path d="M16 54 H84" ${outline}/><rect x="44" y="52" width="12" height="9" rx="2" fill="${W}" ${outline}/>`,
    city: `<rect x="10" y="44" width="22" height="40" fill="${LB}" ${outline}/><rect x="36" y="26" width="24" height="58" fill="${O}" ${outline}/><rect x="64" y="38" width="24" height="46" fill="${S}" ${outline}/><path d="M16 52 H26 M16 60 H26 M16 68 H26 M42 34 H54 M42 42 H54 M42 50 H54 M70 46 H82 M70 54 H82 M70 62 H82" stroke="${W}" stroke-width="2.5"/>`,
    person: `<circle cx="50" cy="32" r="14" fill="${O}" ${outline}/><path d="M22 82 C22 60 34 50 50 50 C66 50 78 60 78 82 Z" fill="${B}" ${outline}/>`,
    calendar: `<rect x="18" y="24" width="64" height="60" rx="4" fill="${W}" ${outline}/><path d="M18 40 H82" ${outline}/><path d="M32 18 V30 M68 18 V30" stroke="${N}" stroke-width="3" stroke-linecap="round"/><rect x="18" y="24" width="64" height="16" rx="4" fill="${B}"/><path d="M30 52 H40 M48 52 H58 M66 52 H76 M30 64 H40 M48 64 H58 M66 64 H76" stroke="${LB}" stroke-width="4" stroke-linecap="round"/>`,
    brain: `<path d="M50 22 C34 16 22 26 22 40 C14 46 16 60 26 64 C26 78 40 84 50 76 C60 84 74 78 74 64 C84 60 86 46 78 40 C78 26 66 16 50 22 Z" fill="${LB}" ${outline}/><path d="M50 22 V76 M32 34 C40 38 40 46 32 52 M68 34 C60 38 60 46 68 52 M30 62 C38 58 40 68 34 72 M70 62 C62 58 60 68 66 72" stroke="${B}" stroke-width="2" fill="none"/>`,
    bulb: `<circle cx="50" cy="42" r="24" fill="${O}" ${outline}/><path d="M40 62 H60 V72 H40 Z" fill="${LB}" ${outline}/><path d="M42 78 H58 M44 84 H56" stroke="${N}" stroke-width="3" stroke-linecap="round"/><path d="M50 18 V10 M24 42 H16 M76 42 H84 M30 24 L24 18 M70 24 L76 18" stroke="${B}" stroke-width="2.5" stroke-linecap="round"/>`,
    magnifier: `<circle cx="44" cy="44" r="24" fill="${LB}" ${outline}/><path d="M62 62 L84 84" stroke="${N}" stroke-width="8" stroke-linecap="round"/><path d="M34 38 C38 34 48 34 52 38" stroke="${W}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M34 50 H54 M34 58 H48" stroke="${B}" stroke-width="2.5" stroke-linecap="round"/>`,
    globe: `<circle cx="50" cy="50" r="34" fill="${LB}" ${outline}/><ellipse cx="50" cy="50" rx="14" ry="34" fill="none" ${outline}/><path d="M16 50 H84 M22 32 H78 M22 68 H78" stroke="${B}" stroke-width="2" fill="none"/>`,
    chart: `<rect x="14" y="76" width="72" height="4" rx="2" fill="${N}"/><rect x="22" y="54" width="14" height="22" rx="2" fill="${LB}" ${outline}/><rect x="43" y="38" width="14" height="38" rx="2" fill="${O}" ${outline}/><rect x="64" y="24" width="14" height="52" rx="2" fill="${S}" ${outline}/>`,
    eye: `<path d="M10 50 C24 26 76 26 90 50 C76 74 24 74 10 50 Z" fill="${W}" ${outline}/><circle cx="50" cy="50" r="14" fill="${B}" ${outline}/><circle cx="50" cy="50" r="5" fill="${W}"/>`,
    tools: `<path d="M20 26 A12 12 0 0 0 28 46 L72 82 A8 8 0 0 0 84 70 L44 30 A12 12 0 0 0 20 26 Z" fill="${LB}" ${outline}/><path d="M78 20 L84 26 L62 48 L56 42 Z" fill="${O}" ${outline}/>`,
  }
  const ALIAS = {
    house: 'house', shop: 'shop', street: 'street', book: 'book', car: 'car',
    water: 'drop', coffee: 'cup', milk: 'carton', bread: 'bread', food: 'plate',
    school: 'school', speech: 'speech', eat: 'plate', come: 'arrow', want: 'heart',
    being: 'circle', need: 'checklist', ask: 'speech', answer: 'speech',
    friend: 'people', clock: 'clock', family: 'people', work: 'briefcase',
    city: 'city', language: 'book', person: 'person', calendar: 'calendar',
    brain: 'brain', idea: 'bulb', research: 'magnifier', globe: 'globe',
    chart: 'chart', eye: 'eye', tools: 'tools', people: 'people',
  }
  FI.motifSVG = function (motif, seedText) {
    const key = ALIAS[motif]
    const h = FI.hash(String(seedText ?? motif ?? 'x'))
    let inner
    if (key) inner = SHAPES[key]
    else {
      const hues = [LB, S, O, '#E8DCC8', '#CFE0EE']
      const c1 = hues[h % hues.length], c2 = hues[(h >> 4) % hues.length]
      const x = 20 + (h % 24), y = 20 + ((h >> 8) % 24)
      inner = `<rect x="${x}" y="${y}" width="46" height="46" rx="9" fill="${c1}" ${outline}/>` +
        `<circle cx="${82 - x + 20}" cy="${76 - y + 12}" r="18" fill="${c2}" ${outline}/>` +
        `<path d="M18 82 H82" stroke="${B}" stroke-width="3" stroke-linecap="round"/>`
    }
    return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true"><rect class="motif-bg" width="100" height="100"/>${inner}</svg>`
  }

  /* ── item helpers ─────────────────────────────────────────── */
  FI.itemMaps = function (pack) {
    return {
      words: new Map(pack.words.map((w) => [w.id, w])),
      sentences: new Map(pack.sentences.map((s) => [s.id, s])),
    }
  }
  FI.itemLabel = function (item, kind) { return kind === 'word' ? item.lemma : item.fiText }
  FI.itemMeaning = function (item, kind) {
    return kind === 'word'
      ? { zh: item.senses[0].zh, en: item.senses[0].en }
      : { zh: item.zhText, en: item.enText }
  }
  FI.itemImage = function (item, kind) {
    return kind === 'word'
      ? item.senses[0].image
      : { path: null, motif: 'speech', altZh: item.zhText, altEn: item.enText, status: 'pending' }
  }
  /** Optional pre-recorded clip declared in the content pack (from CSV).
      null means the UI must fall back to browser speech synthesis. */
  FI.itemAudio = function (item) { return item?.audio?.path || null }
  /** Declared clip length in seconds, 0 when unknown. The UI uses it to hold
      a screen open long enough for an auto-played clip to finish, without
      depending on `ended` events (stubbed audio in the regression suites
      never fires them, and a real clip can stall). */
  FI.itemAudioSec = function (item) { return Number(item?.audio?.durationSec) || 0 }

  // Match what the learner actually sees, including the selected translation.
  const visibleKey = text => FI.strictAnswer(text).replace(/\s+/g, ' ')
  const meaningKey = (item, kind, lang) => {
    const { zh, en } = FI.itemMeaning(item, kind)
    return visibleKey(FI.formatMeaning(zh, en, lang, ' · '))
  }

  // Keep the first candidate (the target) and only distinct distractors.
  FI.distinctOptions = function (items, kind, lang = 'both', limit = Infinity) {
    const labels = new Set(), meanings = new Set(), kept = []
    for (const item of items) {
      const label = visibleKey(FI.itemLabel(item, kind))
      const meaning = meaningKey(item, kind, lang)
      if (!label || !meaning || labels.has(label) || meanings.has(meaning)) continue
      kept.push(item)
      labels.add(label)
      meanings.add(meaning)
      if (kept.length === limit) break
    }
    return kept
  }

  // Resolve the existing answer contract without changing the payload:
  // lessons use item IDs, inflection games use a flag, and checkpoints use
  // strings. Never guess the answer for a malformed or non-choice question.
  FI.answerSlot = function (q) {
    return q.options?.findIndex(o => typeof o === 'string' ? o === q.answer :
      o.correct === true || (o.id != null && o.id === q.itemId)) ?? -1
  }

  // Arrange only newly generated questions, never a stored round during
  // rendering. Seeded tie-breaking preserves repeatability on pause/retry.
  // A sliding window keeps consecutive five-question batches varied without
  // forcing every column to appear or forbidding natural doubles.
  FI.balanceOptions = function (questions, seed, { previous = [], history = [], last = [] } = {}) {
    const prior = new Map(previous.map(q => [q.itemId ?? q, FI.answerSlot(q)]))
    const recent = history.slice(-4)
    const totals = new Map()
    const key = o => typeof o === 'string' ? o : o.id ?? o.text
    let before = last
    return questions.map((q, i) => {
      const correct = FI.answerSlot(q)
      if (correct < 0 || q.options.length < 2) return q
      const options = q.options.slice()
      const count = options.length
      const slots = FI.shuffle(options.map((_, j) => j), seed + i * 104729 + 17)
      const allowed = slots.filter(j =>
        !(recent.at(-1) === j && recent.at(-2) === j) &&
        (count < 3 || recent.filter(x => x === j).length < 2))
      // In a ten-question exam, prefer underused positions in the second
      // half. Retry avoidance takes precedence over this soft preference.
      const old = prior.get(q.itemId ?? q)
      const fresh = allowed.filter(j => j !== old)
      const pool = fresh.length ? fresh : allowed
      const slot = i < 5 ? pool[0] : pool.reduce((a,b) =>
        (totals.get(b) || 0) < (totals.get(a) || 0) ? b : a)
      totals.set(slot, (totals.get(slot) || 0) + 1)
      recent.push(slot)
      if (recent.length > 4) recent.shift()

      // Leave the answer fixed. Swap any repeated distractor with another
      // distractor. Because each option is unique, this removes a collision
      // without introducing another in the exchanged position.
      const [target] = options.splice(correct, 1)
      options.splice(slot, 0, target)
      const others = slots.filter(j => j !== slot)
      for (const j of others) {
        if (key(options[j]) !== before[j]) continue
        const k = others.find(k => k !== j)
        if (k != null) [options[j], options[k]] = [options[k], options[j]]
      }
      before = options.map(key)
      return { ...q, options }
    })
  }

  // Borrow only distractors, never extra questions or review dates. In a
  // mixed review the target determines the fallback level.
  function optionItems(group, source, item, options, seed) {
    const count = options.optionCount ?? 4
    const local = group.itemIds.filter(id => id !== item.id).map(id => source.get(id))
    const candidates = [item, ...FI.shuffle(local, seed)]
    const choose = items => FI.distinctOptions(items, group.kind, options.meaningLang, count)
    const initial = choose(candidates)
    if (initial.length === count) return initial
    const more = [...source.values()].filter(other => other.cefr === item.cefr && !group.itemIds.includes(other.id))
    return choose([...initial, ...FI.shuffle(more, seed)])
  }

  // A one-button quiz or a missing target cannot measure recall.
  const playable = q => q.options.length >= 2 && q.options.some(o => o.id === q.itemId)

  /* ── choice questions: meaning + image → pick from FOUR words ─── */
  FI.buildChoiceQuestions = function (group, pack, options) {
    const maps = FI.itemMaps(pack)
    const scope = options.scopeIds ?? group.itemIds
    const source = group.kind === 'word' ? maps.words : maps.sentences
    const toOption = item => ({ id: item.id, label: FI.itemLabel(item, group.kind) })
    const seed = options.seed ?? FI.hash(group.id)
    const questions = scope.map((itemId, i) => {
      const item = source.get(itemId)
      const meaning = FI.itemMeaning(item, group.kind)
      const choices = optionItems(group, source, item, options, seed + i * 7919)
      return {
        itemId,
        promptZh: meaning.zh,
        promptEn: meaning.en,
        image: FI.itemImage(item, group.kind),
        audioFile: FI.itemAudio(item),
        audioSec: FI.itemAudioSec(item),
        label: FI.itemLabel(item, group.kind),
        options: choices.map(toOption),
      }
    }).filter(playable)
    return FI.balanceOptions(questions, seed, options)
  }

  /* ── cloze: letter-by-letter fill-in, not whole-word typing ──────
     Kept as a named entry point so the build/test harness and legacy
     sessions still resolve; the questions carry letters/reveal/hintOrder
     and are rendered by the shared underline-slot renderer.               */
  FI.buildClozeQuestions = function (group, pack, scopeIds, meaningLang) {
    return FI.buildLetterQuestions(group, pack, scopeIds, 'cloze', meaningLang)
  }

  /* ── 听选 / 找图: FOUR options per question ─────────────────────
     listen    → audio prompt; every option is picture + zh/en meaning,
                 and NEVER exposes the Finnish word (otherwise matching
                 the sound to the spelling bypasses comprehension).
     findImage → ONE meaning in the prompt, no picture; four plain words.
                 q.image / q.audioText / q.audioFile are the reveal payload:
                 only the correctly picked card flips to that picture and
                 plays that word once. Options themselves stay picture-free,
                 otherwise the answer can be guessed by looking at the art. */
  // A picture must be identifiable without a caption. Only use reviewed
  // concrete cues; a WebP path alone is insufficient for abstract words.
  const visualWords = new Set(('talo kauppa katu kirja auto bussi juna polkupyörä kissa koira hevonen kala lintu puu metsä järvi aurinko lumi kukka omena banaani leipä muna kahvi maito pöytä tuoli sänky sohva ovi ikkuna lamppu avain jääkaappi puhelin tietokone vene lentokone koulu sairaala kello pullo laukku kakku viini kirkko linna apina käärme sika rotta ambulanssi robotti kruunu sormus pallo miekka enkeli nukkua laulaa juosta uida kävellä tanssia hypätä leikata kaivaa lentää heittää työntää vetää itkeä palaveri hostelli matkustaa muuttaa kenkä olut herätä puku kävely tanssi häiritä yläkerta baari tupakka kuollut vapauttaa prinsessa keisari pommi kahvila pannu tarjotin ruokalista leipomo leipuri sämpylä ruisleipä korvapuusti ilmoitustaulu äänestys soida kippis tyhjä auki kilo ääni maata haista liikkua tylsä rakkaus laulu nappi jumi kasvattaa tv kärsä ampuja').split(' '))
  // Keep this list narrow. Each image must identify the intended meaning
  // without its caption. A scene that merely illustrates an example sentence
  // (e.g. booking a doctor's appointment) is insufficient for picture quizzes.
  for (const lemma of ['paita','liikennevalo','vasemmalle','oikealle','näppäimistö',
    'karhu','mikroaaltouuni','lasi','bussipysäkki']) visualWords.add(lemma)
  const positions = {yllä:[60,15], yläpuolella:[60,15], alla:[60,85], vieressä:[102,50],
    keskellä:[60,50], vasemmalla:[16,50], oikealla:[104,50], sisällä:[60,50]}
  const frequency = {aina:5, usein:4, joskus:2, harvoin:1, 'ei koskaan':0}
  FI.visualCue = function (word) {
    if (!word) return null
    const {lemma, example} = word
    if (Object.hasOwn(positions, lemma)) return {kind:'position', point:positions[lemma]}
    if (Object.hasOwn(frequency, lemma)) return {kind:'frequency', count:frequency[lemma]}
    const image = word.senses[0].image
    if (visualWords.has(lemma) && image?.path && image.status === 'ready') return {kind:'art', path:image.path}
    // Remove every occurrence of the target. If the lemma also appears in a
    // different form, fall back to the gloss instead of exposing the answer.
    if (!example?.token) return null
    const target = example.token.toLowerCase()
    const line = example.fi.replace(/[\p{L}'’-]+(?::[\p{L}]+)?/gu, token =>
      token.toLowerCase() === target ? '____' : token)
    if (!line.includes('____') || !/\p{L}/u.test(line) ||
        line.toLowerCase().split(/[^\p{L}]+/u).includes(lemma.toLowerCase())) return null
    return {kind:'context', line}
  }

  FI.buildSelectQuestions = function (group, pack, options) {
    const maps = FI.itemMaps(pack)
    const source = group.kind === 'word' ? maps.words : maps.sentences
    const scope = options.scopeIds ?? group.itemIds
    const seed = options.seed ?? FI.hash(group.id)
    const toOption = item => {
      const meaning = FI.itemMeaning(item, group.kind)
      return {
        id: item.id,
        // Listen hides the word entirely; find-image needs plain text words.
        ...(options.hideLabel ? {} : { label: FI.itemLabel(item, group.kind) }),
        // A picture on every option gives the answer away. Find-image keeps
        // its single picture on the question (revealed only after a flip).
        ...(options.textOnly ? {} : { image: FI.itemImage(item, group.kind) }),
        zh: meaning.zh,
        en: meaning.en,
      }
    }
    const questions = scope.map((itemId, i) => {
      const item = source.get(itemId)
      const meaning = FI.itemMeaning(item, group.kind)
      const choices = optionItems(group, source, item, options, seed + i * 7919)
      return {
        itemId,
        label: FI.itemLabel(item, group.kind), // only used for feedback in find-image
        correctMeaning: FI.formatMeaning(meaning.zh, meaning.en, options.meaningLang ?? 'both'),
        // One meaning only: the picture is NOT in the prompt for find-image.
        promptZh: meaning.zh,
        promptEn: meaning.en,
        // Reveal payload for the flip + one-shot autoplay on a correct pick.
        audioText: group.kind === 'word' ? item.lemma : item.fiText,
        audioFile: FI.itemAudio(item),
        audioSec: FI.itemAudioSec(item),
        image: FI.itemImage(item, group.kind),
        options: choices.map(toOption),
      }
    }).filter(playable)
    return FI.balanceOptions(questions, seed, options)
  }

  /* ── 单词匹配: two independently shuffled rows ------------------ */
  // Prefer a part of speech, then the shortest distinguishing spelling cue.
  // Compute against the entire board so cues never change as tiles disappear.
  FI.matchLabels = function ({ left, right }, lang) {
    const words = new Map(left.map(x => [x.id, x]))
    const part = x => lang === 'zh' ? x.posZh : x.pos
    const labels = new Map(right.map(x => [x.id, x.zh == null ? x.label : FI.formatMeaning(x.zh, x.en, lang, ' · ')]))
    const keys = new Map([...labels].map(([id, text]) => [id, visibleKey(text)]))
    for (const [id, key] of keys) {
      const peers = left.filter(x => x.id !== id && keys.get(x.id) === key)
      if (!peers.length) continue
      const word = words.get(id).label
      const pos = part(words.get(id))
      if (pos && peers.every(x => part(x) && part(x) !== pos)) {
        labels.set(id, `${labels.get(id)} (${pos})`)
        continue
      }
      let n = 1
      while (n < word.length && peers.some(x => visibleKey(x.label).startsWith(visibleKey(word.slice(0, n))))) n++
      labels.set(id, `${labels.get(id)} (${word.slice(0, n)}${n < word.length ? '…' : ''})`)
    }
    return labels
  }

  FI.buildMatchPairs = function (group, pack, scopeIds, seed, meaningLang = 'both') {
    const maps = FI.itemMaps(pack)
    const source = group.kind === 'word' ? maps.words : maps.sentences
    const s = seed ?? FI.hash(group.id)
    const items = (scopeIds ?? group.itemIds).map((id) => {
      const item = source.get(id)
      const meaning = FI.itemMeaning(item, group.kind)
      return {
        id,
        label: FI.itemLabel(item, group.kind),
        zh: meaning.zh,
        en: meaning.en,
        pos: item.pos, posZh: item.posZh,
        // The Finnish row is read aloud when tapped, so it carries its clip.
        audioFile: FI.itemAudio(item),
        audioSec: FI.itemAudioSec(item),
      }
    })
    const left = FI.shuffle(items.map(({ id, label, pos, posZh, audioFile, audioSec }) =>
      ({ id, label, pos, posZh, audioFile, audioSec })), s)
    let right = FI.shuffle(items.map(({ id, zh, en }) => ({ id, zh, en })), s + 577)
    // Never hand the learner an already aligned board.
    if (left.length > 1 && left.every((x, i) => x.id === right[i].id)) {
      right = [...right.slice(1), right[0]]
    }
    const labels = FI.matchLabels({ left, right }, meaningLang)
    for (const tile of right) tile.label = labels.get(tile.id)
    return { left, right }
  }

  /* Randomly reveal a few letters for cloze. Deterministic per (group, word)
     so a paused session resumes with exactly the same gaps. */
  FI.randomReveal = function (letters, seed) {
    const n = letters.length
    if (n <= 1) return letters.map(() => false)
    const count = Math.max(1, Math.min(n - 1, Math.round(n * 0.4)))
    const picked = new Set(FI.shuffle(letters.map((_, i) => i), seed >>> 0).slice(0, count))
    return letters.map((_, i) => picked.has(i))
  }

  /* ── 填空 / 听写: one underline per letter ----------------------
     cloze     → a random subset of letters is given, the rest are blanks
     dictation → no letter is given, strict per-letter scoring
     The old "spelling" mode was removed because it duplicated cloze.  */
  // Glosses are deliberately short on cards. A spelling test, however,
  // must specify one target even if another valid Finnish translation is
  // in a different group. Index the whole pack once per language and keep
  // the index private to that pack so external imports cannot collide.
  const spellingIndexes = new WeakMap()
  FI.spellingMeaning = function (item, pack) {
    let index = spellingIndexes.get(pack)
    if (!index) {
      index = { zh:new Map(), en:new Map() }
      for (const word of pack.words) {
        const meaning = FI.itemMeaning(word, 'word')
        for (const lang of ['zh','en']) {
          const key = meaning[lang].trim().toLowerCase()
          if (!index[lang].has(key)) index[lang].set(key,new Set())
          index[lang].get(key).add(word.lemma.toLowerCase())
        }
      }
      spellingIndexes.set(pack,index)
    }
    const result = {...FI.itemMeaning(item,'word')}
    for (const lang of ['zh','en']) {
      const matches = index[lang].get(result[lang].trim().toLowerCase())
      if (!matches || matches.size < 2) continue
      // Length handles prefix words. For equal lengths, show just enough
      // of the beginning to distinguish them. Preserve Finnish ä, ö and å.
      const word = item.lemma.toLowerCase()
      const others = [...matches].filter(w => w !== word && w.length === word.length)
      let n = 1
      while (n < word.length && others.some(w => w.startsWith(word.slice(0,n)))) n++
      const clue = word.slice(0,n) + '＿'.repeat(word.length-n)
      result[lang] += ' · ' + clue
    }
    return result
  }

  // Build cloze context only from an attested, complete token. A substring
  // match would leave a suffix visible and could imply the wrong case.
  FI.contextPrompt = function (word) {
    const line = word?.example?.fi
    if (!line || !word.lemma) return null
    const tokens = [...line.matchAll(/[\p{L}-]+/gu)]
    const hits = tokens.filter(t => t[0].toLowerCase() === word.lemma.toLowerCase())
    if (hits.length !== 1 || tokens.length < 3) return null
    const hit = hits[0]
    return line.slice(0,hit.index) + '______' + line.slice(hit.index + hit[0].length)
  }

  FI.buildLetterQuestions = function (group, pack, scopeIds, mode, meaningLang = 'both') {
    const maps = FI.itemMaps(pack)
    const source = group.kind === 'word' ? maps.words : maps.sentences
    return (scopeIds ?? group.itemIds).map((id) => {
      const item = source.get(id)
      const meaning = group.kind === 'word' && mode === 'cloze'
        ? FI.spellingMeaning(item,pack) : FI.itemMeaning(item, group.kind)
      let answer = FI.itemLabel(item, group.kind)
      const target = group.kind === 'sentence' ? FI.sentenceTarget?.(item) : null
      let fiLine = target?.fiLine ?? null
      if (target) answer = target.answer
      else if (group.kind === 'sentence') {
        // External packs may not yet supply practice objectives.
        const token = (item.gloss ?? []).find(g => g.senseId)?.token ?? item.fiText.split(' ')[0]
        answer = token.replace(/[.,!?]/g, '')
        fiLine = item.fiText.replace(answer, '______')
      }
      const letters = FI.lettersOf(answer)
      const isDictation = mode === 'dictation'
      const seed = FI.hash(`${group.id}:${id}:${mode}`)
      const randomReveal = FI.randomReveal(letters, seed)
      // Spaces and hyphens are not Finnish letters. They stay visible so the
      // 12 clickable letters can always complete every remaining blank.
      const reveal = letters.map((ch, i) =>
        !FI.isFinnishLetter(ch) || (isDictation ? false : randomReveal[i]))
      return {
        itemId: id,
        answer,
        letters,
        reveal,
        keyboard: FI.buildLetterPool(letters, reveal, seed),
        promptZh: meaning.zh,
        promptEn: meaning.en,
        fiLine, target,
        image: FI.itemImage(item, group.kind),
        audioText: group.kind === 'word' ? item.lemma : item.fiText,
        audioFile: FI.itemAudio(item),
        audioSec: FI.itemAudioSec(item),
      }
    })
  }

  FI.nextGroupId = function (groupIndex, groupId) {
    const list = groupIndex.groups
    const i = list.findIndex((g) => g.id === groupId)
    if (i < 0 || i === list.length - 1) return null
    // Two parallel tracks: word groups stay on the word track, sentence
    // groups on the sentence track. Only when a track is exhausted do we
    // fall back to the immediate next group in the index.
    const sameTrack = list.slice(i + 1).find((g) => g.kind === list[i].kind)
    return (sameTrack ?? list[i + 1])?.id ?? null
  }
})()
