// Тестовая воронка: шаги — данные, вёрстка — компоненты из components/funnel по полю type.
// Боевая воронка на 20+ шагов возьмёт тот же Funnel со своим массивом.
//
// Вопросы и ключи ответов — из онбординга приложения (features/onboarding/quiz.js),
// без возраста. goals там multi-select, здесь один ответ, поэтому значение — строка.
// screenTime в приложении — часы с ползунка, здесь ключ ответа — те же часы
// (верх шкалы 12 = «12 и больше»), лицо маскота — как screenTimeMascot().
export const STEPS = [
  {
    id: 'intro',
    type: 'intro',
    overline: 'rotshield · for iphone',
    title: 'Block the apps',
    emphasis: 'that eat your day.',
    body: 'Rotshield is an iPhone app that closes the apps you choose — on a schedule, all day, or once a daily limit runs out. Four quick questions, and your plan is ready.',
    cta: 'Start',
    caption: 'Requires iOS 18 or later',
  },
  {
    id: 'goals',
    type: 'question',
    summary: 'Main goal',
    title: "What's your main goal?",
    hint: 'Pick the one that matters most',
    options: [
      { key: 'procrastination', label: 'Beat procrastination' },
      { key: 'focus', label: 'Be more focused at work' },
      { key: 'stress', label: 'Reduce stress and anxiety' },
      { key: 'addiction', label: 'Break an addiction loop' },
      { key: 'study', label: 'Study more productively' },
    ],
  },
  {
    id: 'distraction',
    type: 'question',
    summary: 'Distraction',
    title: 'How easily are you distracted?',
    hint: 'Be honest — nobody sees this',
    options: [
      { key: 'easily', label: 'Easily distracted', sub: 'The phone is in my hand before I decide' },
      { key: 'sometimes', label: 'Occasionally distracted', sub: "Some days hold, some don't" },
      { key: 'rarely', label: 'Rarely distracted', sub: 'I just want the numbers' },
    ],
  },
  {
    id: 'timeManagement',
    type: 'question',
    summary: 'Time management',
    title: 'Rate your time management',
    hint: 'No wrong answer',
    options: [
      { key: 'low', label: 'Not great', sub: 'The day happens to me', mascot: 'depleted' },
      { key: 'mid', label: 'Average', sub: 'Good mornings, lost evenings', mascot: 'tired' },
      { key: 'high', label: 'Great', sub: 'I keep my own schedule', mascot: 'thriving' },
    ],
  },
  {
    id: 'screenTime',
    type: 'question',
    summary: 'Screen time',
    title: 'Your daily screen time?',
    hint: "We don't judge, you can tell us the truth!",
    options: [
      { key: 2, label: 'Up to 2 hours', mascot: 'thriving' },
      { key: 4, label: '3 – 4 hours', mascot: 'bright' },
      { key: 6, label: '5 – 6 hours', mascot: 'tired' },
      { key: 9, label: '7 – 9 hours', mascot: 'frayed' },
      { key: 12, label: '10 hours or more', mascot: 'depleted' },
    ],
  },
  {
    id: 'analyzing',
    type: 'interstitial',
    title: 'Analyzing your answers…',
    durationMs: 1800,
  },
  {
    id: 'email',
    type: 'email',
    title: 'Enter your email',
    hint: "You'll sign in to the Rotshield app with it — no password, just a code we email you.",
    cta: 'Continue',
  },
  {
    id: 'paywall',
    type: 'paywall',
    title: 'Your plan is ready',
    hint: 'What you told us, and what Rotshield Pro gives you.',
    recap: ['goals', 'screenTime', 'distraction'],
    includes: [
      'Block the apps you pick — on a schedule, all day, or after a daily limit',
      'A focus timer for one stretch of work',
      'A minute of breathing opens a 15-minute window when you really need in',
    ],
    plans: ['yearlyTrial', 'weekly'],
    defaultPlan: 'yearlyTrial',
  },
  {
    id: 'success',
    type: 'success',
    title: "You're all set.",
    activation: 'Open the app and enter this email to activate Pro.',
  },
];
