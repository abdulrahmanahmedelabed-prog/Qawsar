// قوسر — خطة التدريب: التأسيس ثم الاحتراف ثم الأساطير
//
// A lesson overrides range settings (`setup`), may switch on special mechanics
// (`mech`), and is graded by a metric with three star thresholds (`goal`).
//   metric: avg (mean points per arrow) · clean (clean kills / golds)
//           hits (arrows on target) · reach (arrows reaching the end wall)
//           split (arrows that split an earlier one) · distance (best flight, m)
// mech keys are documented in game.js (applyMech).

const avg = (pass) => ({ metric: 'avg', stars: [pass, pass + 1.5, Math.min(10, pass + 3)] });
const count = (metric, ...stars) => ({ metric, stars });

const FOUNDATION = [
  { title: 'الوقفة والسحب الكامل', setup: { target: 'face', distance: 10, windSpeed: 0 }, arrows: 6, goal: avg(6),
    tip: 'قف جانبياً للهدف وقدماك بعرض كتفيك. اسحب حتى يمتلئ المؤشر تماماً ثم أطلق خلال ثانيتين أو ثلاث. السحب الكامل نفسه في كل رمية هو أساس الدقة.' },
  { title: 'نقطة الارتكاز الثابتة', setup: { target: 'face', distance: 18, windSpeed: 0 }, arrows: 6, goal: avg(6),
    tip: 'نقطة الارتكاز هي مكان اليد عند الوجه عند اكتمال السحب. ثباتها يجعل كل سهم يخرج بالسرعة والزاوية نفسها، فتتجمّع السهام.' },
  { title: 'المسافة وسقوط السهم', setup: { target: 'face', distance: 30, windSpeed: 1 }, arrows: 6, goal: avg(5),
    tip: 'على 30 م يسقط السهم أكثر من متر عن خط إطلاقه. ارفع القوس قليلاً فوق المركز، ولاحظ «السقوط عن خط السهم» في لوحة النتائج.' },
  { title: 'قراءة الريح', setup: { target: 'face', distance: 30, windSpeed: 5, gust: true }, arrows: 6, goal: avg(5),
    tip: 'راقب كمّ الريح البرتقالي: كلما ارتفع زادت الريح. الريح من اليمين تدفع السهم يساراً، فصوّب يميناً بقدر الانحراف، وأطلق في لحظة هدوء الهبّة.' },
  { title: 'القرطاس', setup: { target: 'qirtas', distance: 40, windSpeed: 2, windFrom: 270, gust: true }, arrows: 6, goal: avg(5),
    tip: 'القرطاس هدف الرماة العرب قديماً. «الخاسق» سهم يصيب قلبه ويثبت فيه، وكان أعلى مراتب الإصابة.' },
  { title: 'الهدف العابر', setup: { target: 'face', distance: 20, motion: 'crossing', targetSpeed: 2, windSpeed: 0 }, arrows: 6, goal: avg(4),
    tip: 'السهم يحتاج زمناً ليصل، والهدف يتحرك خلاله. صوّب أمامه بمقدار سرعته مضروبة في زمن الطيران، ولا توقف حركة قوسك لحظة الإطلاق.' },
  { title: 'الغزال الواقف', setup: { target: 'deer', distance: 30, windSpeed: 1 }, arrows: 4, goal: count('clean', 2, 3, 4),
    tip: 'المقتل خلف الكتف الأمامي في الثلث السفلي من الصدر، حيث القلب والرئتان. أي إصابة نافذة تُسقطه، لكن المقتل أوسع مكان وأثبته، فاجعله نقطة تصويبك.' },
  { title: 'الأرنب المراوغ', setup: { target: 'hare', distance: 15, motion: 'crossing', targetSpeed: 3, windSpeed: 0 }, arrows: 5, goal: count('clean', 1, 2, 4),
    tip: 'الأرنب يجري ثم يقف لحظة ثم يجري. أسهل رمية حين يقف، أو صوّب أمامه وهو يجري، والطاقة اللازمة له قليلة فيكفي أي قوس، وأي إصابة فيه تُسقطه.' },
  { title: 'الغزال المُقبل', setup: { target: 'deer', distance: 40, motion: 'approaching', targetSpeed: 2, windSpeed: 1, windFrom: 270 }, arrows: 3, goal: count('clean', 1, 2, 3),
    tip: 'الغزال المقبل يقترب أثناء طيران السهم فيبدو المقتل أصغر من الأمام. صوّب أخفض قليلاً، والأفضل أن تنتظره حتى يقترب.' },
  { title: 'الحبارى', setup: { target: 'houbara', distance: 30, motion: 'receding', targetSpeed: 1.5, windSpeed: 2, gust: true }, arrows: 4, goal: count('clean', 1, 2, 3),
    tip: 'الحبارى تمشي مبتعدة، وإن أخطأتها قريباً طارت. السهم الأول هو الأهم، فخذ وقتك فيه.' },
  { title: 'الطائر في الجو', setup: { target: 'bird', distance: 18, motion: 'crossing', targetSpeed: 4, windSpeed: 0.5 }, arrows: 6, goal: count('clean', 1, 2, 3),
    tip: 'الطائر أسرع الأهداف. تابعه بالقوس وأطلق وأنت تتحرك معه، وصوّب أمامه بجسمين أو ثلاثة.' },
  { title: 'المسافة الأولمبية', setup: { target: 'face', distance: 70, windSpeed: 3, windFrom: 45, gust: true }, arrows: 6, goal: avg(4),
    tip: 'على 70 م يطير السهم أكثر من ثانية، فيتضاعف أثر الريح والسحب الناقص. ثبات السحب هنا أهم من أي شيء.' },
];

const PRO = [
  { title: 'المسافة المجهولة', setup: { target: 'face', windSpeed: 1 }, mech: { distRange: [20, 50], hideDistance: true }, arrows: 6, goal: avg(5),
    tip: 'في الميدان والصيد لا أحد يخبرك بالمسافة. الهدف قطره 122 سم: قارن حجمه بما تراه، وصحّح بعد كل سهم. تقدير المسافة أهم مهارة للرامي المحترف.' },
  { title: 'الريح بلا أرقام', setup: { target: 'face', distance: 35, windSpeed: 5, windFrom: 270, gust: true }, mech: { hideWind: true }, arrows: 6, goal: avg(5),
    tip: 'لا أرقام بعد اليوم. كمّ الريح المتدلّي يعني هدوءاً، والأفقي يعني ريحاً قوية (نحو 8 م/ث). واستمع: صوت الريح يعلو مع قوتها.' },
  { title: 'الرمي صعوداً', setup: { target: 'face', distance: 30, windSpeed: 0 }, mech: { elevation: 10 }, arrows: 6, goal: avg(5),
    tip: 'الهدف فوق تلّ بارتفاع 10 م. الجاذبية تعمل على المسافة الأفقية لا على طول خط النظر، فالسهم صعوداً ونزولاً يميل لأن يعلو. صوّب أخفض مما تتوقع.' },
  { title: 'الرمي من البرج', setup: { target: 'deer', distance: 30, windSpeed: 1 }, mech: { archerHeight: 8 }, arrows: 4, goal: count('clean', 2, 3, 4),
    tip: 'أنت على برج مراقبة بارتفاع 8 م، كما يفعل صيادو اليوم. الرمي للأسفل يرفع الإصابة أيضاً، والمقتل يُرى من الأعلى أضيق.' },
  { title: 'الرمي السريع', setup: { target: 'face', distance: 18, windSpeed: 0 }, mech: { timeLimit: 14 }, arrows: 6, goal: avg(5),
    tip: 'ستة أسهم في 14 ثانية. الرماة القدماء كانوا يمسكون عدة أسهم في يد القوس. السرعة تأتي من الإيقاع الثابت لا من العجلة.' },
  { title: 'الأهداف المتبدّلة', setup: { target: 'face', windSpeed: 1 }, mech: { perShot: { dist: [15, 45], x: [-8, 8] } }, arrows: 6, goal: avg(5),
    tip: 'بعد كل سهم ينتقل الهدف إلى مكان ومسافة جديدين. انظر إلى رقم المسافة أولاً، ثم اختر ارتفاع قوسك.' },
  { title: 'الرامي الماشي', setup: { target: 'face', distance: 25, windSpeed: 0 }, mech: { archerMove: { speed: 1.4, span: 6 } }, arrows: 6, goal: avg(5),
    tip: 'أنت تمشي جانبياً، والسهم يرث سرعتك. صوّب قليلاً عكس اتجاه مشيك، أو أطلق لحظة الدوران حين تتوقف.' },
  { title: 'تسعون متراً', setup: { target: 'face', distance: 90, windSpeed: 4, gust: true }, mech: { windShift: true }, arrows: 6, goal: avg(2.5),
    tip: 'الريح هنا تغيّر اتجاهها لا قوتها فقط. راقب الكمّين القريب والبعيد، فقد يختلفان.' },
  { title: 'الصيد بين الأشجار', setup: { target: 'deer', distance: 35, windSpeed: 1 }, mech: { obstacles: 10 }, arrows: 4, goal: count('clean', 2, 3, 4),
    tip: 'السهم يحتاج ممراً نظيفاً طول مساره، لا عند الهدف فقط. تذكّر أن مساره يعلو في المنتصف، فقد يصيب غصناً لا تراه في خط نظرك.' },
  { title: 'الغزال الحذِر', setup: { target: 'deer', distance: 30, windSpeed: 1 }, mech: { fleeAfter: 4 }, arrows: 3, goal: count('clean', 1, 2, 3),
    tip: 'الغزال سيشعر بك بعد أربع ثوانٍ ويهرب. حضّر الرمية قبل أن تسحب، واسحب وأطلق في حركة واحدة.' },
  { title: 'ضوء الفجر', setup: { target: 'deer', distance: 40, windSpeed: 1 }, mech: { light: 'dawn' }, arrows: 4, goal: count('clean', 2, 3, 4),
    tip: 'أكثر الصيد يكون عند الفجر والغروب. الضوء الخافت يخدع في تقدير المسافة، فاعتمد على شكل الحيوان كاملاً.' },
  { title: 'الاختبار النهائي', setup: { target: 'deer', motion: 'crossing', targetSpeed: 3, windSpeed: 3, gust: true, assist: 'expert' },
    mech: { distRange: [30, 50], hideDistance: true, hideWind: true, obstacles: 6 }, arrows: 5, goal: count('clean', 2, 3, 4),
    tip: 'كل ما تعلّمته معاً: مسافة مجهولة، وريح بلا أرقام، وأشجار، وغزال يعبر، ولا مساعدة. من يجتازه نَبّال.' },
];

const LEGEND = [
  { title: 'ساحة أوقميداني', setup: { target: 'flight', bow: 'turkish', drawWeight: 150, arrow: 'siper', strength: 170, windSpeed: 2, windFrom: 180, gust: false },
    mech: { arena: 'flight', bowPatch: { drawLength: 30, virtualMass: 0.005 }, stele: [800, 'شاهد عثماني'] }, arrows: 6, goal: count('distance', 650, 750, 820),
    tip: 'في ساحة الرماية بإسطنبول نُصبت شواهد حجرية لرميات تجاوزت 800 م. استعمل الرماة قوساً ثقيلاً وسهماً خفيفاً يُسحب خلف القوس بأداة «السِّبَر». ابحث عن زاوية الإطلاق المثلى (قرب 38°) واستغل الريح الخلفية.' },
  { title: 'حجر يسونكي', setup: { target: 'flight', bow: 'mongol', drawWeight: 125, arrow: 'siper', strength: 150, windSpeed: 0 },
    mech: { arena: 'flight', stele: [536, 'حجر جنكيز خان'] }, arrows: 6, goal: count('distance', 510, 530, 545),
    tip: 'نقش «حجر جنكيز خان» (نحو 1225م) يسجّل أن يسونكي، ابن أخي جنكيز خان، رمى 335 «ألد»، أي نحو 500 إلى 540 م بحسب تقدير طول الألد. هل تبلغ الحجر؟' },
  { title: 'رواق المعبد', setup: { target: 'endwall', distance: 120, bow: 'yumi', drawWeight: 110, arrow: 'toshiya', strength: 130, windSpeed: 0, assist: 'mid' },
    mech: { arena: 'toshiya', kneel: true }, arrows: 10, goal: count('reach', 5, 7, 9),
    tip: 'في معبد سانجوسانغين-دو بكيوتو يرمي الرماة على طول رواق 120 م وسقفه منخفض، فلا يجوز أن يعلو السهم. عام 1686 أوصل وادا دايهاتشيرو 8133 سهماً إلى نهايته في 24 ساعة. رمية مسطّحة وقوية.' },
  { title: 'الرماية الكورية', setup: { target: 'gwan', distance: 145, bow: 'korean', drawWeight: 50, arrow: 'bamboo', strength: 60, windSpeed: 2, gust: true },
    mech: {}, arrows: 5, goal: count('hits', 3, 4, 5),
    tip: 'الرماية الكورية التقليدية (غونغدو) ما زالت تُمارس اليوم على لوح يبعد 145 م. السهم يطير قرابة ثلاث ثوانٍ، فالريح هي خصمك الأكبر.' },
  { title: 'رماية الخيل', setup: { target: 'face', distance: 10, bow: 'hungarian', arrow: 'cane', windSpeed: 1 },
    mech: { arena: 'horse', archerMove: { speed: 8, span: 30 }, freeYaw: true }, arrows: 6, goal: avg(5.5),
    tip: 'فرسك يعدو بسرعة 8 م/ث، والسهم يرث هذه السرعة. صوّب خلف الهدف قليلاً (عكس اتجاه الجري) وأطلق حين تحاذيه.' },
  { title: 'الرمية البارثية', setup: { target: 'face', distance: 10, bow: 'hungarian', arrow: 'cane', windSpeed: 1 },
    mech: { arena: 'horse', archerMove: { speed: 7, span: 30 }, freeYaw: true, parthian: true }, arrows: 6, goal: avg(4.5),
    tip: 'اشتهر رماة الخيل البارثيون بالرمي إلى الخلف وهم يبتعدون. لا تُحسب الرمية إلا بعد تجاوز الهدف بخمسة أمتار: التفت وأطلق والفرس يبتعد.' },
  { title: 'الرمي المقوّس', setup: { target: 'clout', distance: 150, bow: 'arabic', arrow: 'cane', windSpeed: 3, gust: true },
    mech: { arena: 'clout' }, arrows: 6, goal: count('avg', 3, 4, 5),
    tip: 'الهدف راية على الأرض على بُعد 150 م خلف سور. هذه رماية «الكلاوت» (clout) التي ما زالت تُمارس (والسور هنا من اللعبة فقط)، وتشبه رمي الجيوش القديمة. الزاوية العالية تجعل الريح أشد أثراً.' },
  { title: 'الطائر في العاصفة', setup: { target: 'bird', distance: 35, motion: 'crossing', targetSpeed: 8, windSpeed: 6, gust: true }, arrows: 8, goal: count('clean', 2, 3, 4),
    tip: 'طائر سريع وريح عاتية. تقدّم أمامه كثيراً، وعوّض الريح، وأطلق دون أن توقف القوس.' },
  { title: 'شقّ السهم', setup: { target: 'face', distance: 20, windSpeed: 0.5, gust: false, sway: true }, mech: { split: true }, arrows: 12, goal: count('split', 1, 2, 2),
    tip: 'أن يصيب سهمك مؤخرة سهم سابق فيشقّه: أسطورة شعبية لكنها ممكنة فيزيائياً، ونادرة جداً حتى عند الأبطال. لا يكفي الحظ: تحتاج سحباً وتصويباً متطابقين تماماً.' },
  { title: 'السهام الخمسة', setup: { target: 'face', distance: 18, windSpeed: 0 }, mech: { timeLimit: 9 }, arrows: 5, goal: avg(6.5),
    tip: 'خمسة أسهم في تسع ثوانٍ، وبدقة. كتب الرماة العرب عن الرمي المتتابع السريع بالأسهم المحمولة في يد القوس.' },
  { title: 'ثلاثمئة متر', setup: { target: 'face', distance: 300, bow: 'turkish', drawWeight: 110, arrow: 'flight', strength: 120, windSpeed: 2, gust: true },
    mech: { faceScale: 0.246 }, arrows: 12, goal: count('hits', 1, 2, 4),
    tip: 'هدف قطره 30 سم على 300 م بقوس تقليدي: لم أجد من سجّل هذا. يجمع قوس الأوّلين مع قراءة الريح الحديثة. السهم يطير قرابة أربع ثوانٍ، فكل هبّة تهمّ.' },
  { title: 'الرامي الكامل', setup: { target: 'deer', motion: 'crossing', targetSpeed: 4, windSpeed: 3, gust: true, assist: 'expert' },
    mech: { distRange: [35, 60], hideDistance: true, hideWind: true, windShift: true, obstacles: 6, archerMove: { speed: 1.4, span: 5 } }, arrows: 5, goal: count('clean', 2, 3, 4),
    tip: 'التحدي الأخير: تمشي، والغزال يعبر، والمسافة مجهولة، والريح تتقلّب بلا أرقام، والأشجار بينكما. من يجتازه أسطورة قوسر.' },
];

export const TIERS = [
  { id: 'f', name: 'التأسيس', rank: 'رامٍ', lessons: FOUNDATION, xp: 100 },
  { id: 'p', name: 'الاحتراف', rank: 'نَبّال', lessons: PRO, xp: 200 },
  { id: 'l', name: 'الأساطير', rank: 'أسطورة قوسر', lessons: LEGEND, xp: 400 },
];
// keys keep each lesson's original place (saved progress and the lesson videos use them);
// the lessons are then shown from easiest to hardest
const ORDER = { f: [1, 2, 3, 7, 6, 4, 5, 10, 9, 8, 12, 11], p: [3, 5, 7, 1, 4, 2, 6, 9, 10, 11, 8, 12], l: [2, 1, 3, 10, 5, 7, 6, 4, 8, 11, 9, 12] };
TIERS.forEach((t) => {
  t.lessons.forEach((l, i) => { l.key = `${t.id}${i + 1}`; l.tier = t; });
  t.lessons = ORDER[t.id].map((k) => t.lessons[k - 1]);
  t.lessons.forEach((l, i) => { l.n = i + 1; });
});
export const LESSONS = TIERS.flatMap((t) => t.lessons);
export const lessonByKey = (k) => LESSONS.find((l) => l.key === k);

/** Value of the lesson's metric for a finished run. */
export function metricValue(lesson, r) {
  switch (lesson.goal.metric) {
    case 'avg': return r.total / lesson.arrows;
    case 'distance': return r.best;
    default: return r[lesson.goal.metric] || 0;
  }
}
/** 0–3 stars. */
export function starsFor(lesson, r) {
  const v = metricValue(lesson, r);
  return lesson.goal.stars.filter((t) => v >= t - 1e-9).length;
}
/** Short Arabic description of what passing needs. */
export function goalText(lesson) {
  const p = lesson.goal.stars[0], n = lesson.arrows;
  switch (lesson.goal.metric) {
    case 'avg': return `متوسط ${p} نقاط أو أكثر في ${n} أسهم`;
    case 'clean': return `${p} إصابة نظيفة على الأقل من ${n} أسهم`;
    case 'hits': return `${p} إصابة على الأقل من ${n} أسهم`;
    case 'reach': return `أن يبلغ ${p} أسهم على الأقل نهاية الرواق من ${n}`;
    case 'split': return `أن تشقّ سهماً واحداً على الأقل في ${n} أسهم`;
    case 'distance': return `رمية تبلغ ${p} م أو أكثر (النجمة الثالثة عند ${lesson.goal.stars[2]} م)`;
    default: return '';
  }
}
