// قوسر — خطة التدريب المتدرّجة
// Each lesson overrides the range settings, gives a teaching tip, and passes
// on either the average score (target faces) or a count of clean hits (hunting).
export const LESSONS = [
  { id: 1, title: 'الوقفة والسحب الكامل', setup: { target: 'face', distance: 10, motion: 'static', windSpeed: 0, gust: false },
    arrows: 6, goal: { type: 'avg', pass: 6 },
    tip: 'قف جانبياً للهدف وقدماك بعرض كتفيك. اسحب حتى يمتلئ المؤشر تماماً ثم أطلق خلال ثانيتين أو ثلاث. السحب الكامل نفسه في كل رمية هو أساس الدقة.' },
  { id: 2, title: 'نقطة الارتكاز الثابتة', setup: { target: 'face', distance: 18, motion: 'static', windSpeed: 0, gust: false },
    arrows: 6, goal: { type: 'avg', pass: 6 },
    tip: 'نقطة الارتكاز هي مكان اليد عند الوجه عند اكتمال السحب. ثباتها يجعل كل سهم يخرج بالسرعة والزاوية نفسها، فتتجمّع السهام.' },
  { id: 3, title: 'المسافة وسقوط السهم', setup: { target: 'face', distance: 30, motion: 'static', windSpeed: 1, windFrom: 90, gust: false },
    arrows: 6, goal: { type: 'avg', pass: 5 },
    tip: 'على 30 م يسقط السهم أكثر من متر عن خط إطلاقه. ارفع القوس قليلاً فوق المركز، ولاحظ «السقوط عن خط السهم» في لوحة النتائج.' },
  { id: 4, title: 'قراءة الريح', setup: { target: 'face', distance: 30, motion: 'static', windSpeed: 5, windFrom: 90, gust: true },
    arrows: 6, goal: { type: 'avg', pass: 5 },
    tip: 'راقب كمّ الريح البرتقالي: كلما ارتفع زادت الريح. الريح من اليمين تدفع السهم يساراً، فصوّب يميناً بقدر الانحراف، وأطلق في لحظة هدوء الهبّة.' },
  { id: 5, title: 'القرطاس', setup: { target: 'qirtas', distance: 40, motion: 'static', windSpeed: 2, windFrom: 270, gust: true },
    arrows: 6, goal: { type: 'avg', pass: 5 },
    tip: 'القرطاس هدف الرماة العرب قديماً. «الخاسق» سهم يصيب قلبه ويثبت فيه، وكان أعلى مراتب الإصابة.' },
  { id: 6, title: 'الهدف العابر', setup: { target: 'face', distance: 20, motion: 'crossing', targetSpeed: 2, windSpeed: 0, gust: false },
    arrows: 6, goal: { type: 'avg', pass: 4 },
    tip: 'السهم يحتاج زمناً ليصل، والهدف يتحرك خلاله. صوّب أمامه بمقدار سرعته مضروبة في زمن الطيران، ولا توقف حركة قوسك لحظة الإطلاق.' },
  { id: 7, title: 'الغزال الواقف', setup: { target: 'deer', distance: 30, motion: 'static', windSpeed: 1, windFrom: 90, gust: false },
    arrows: 4, goal: { type: 'clean', pass: 2 },
    tip: 'المقتل خلف الكتف الأمامي في الثلث السفلي من الصدر، حيث القلب والرئتان. لا تصوّب على الرأس ولا المؤخرة: هدف صغير وجرح بلا قتل.' },
  { id: 8, title: 'الأرنب المراوغ', setup: { target: 'hare', distance: 15, motion: 'crossing', targetSpeed: 4, windSpeed: 0, gust: false },
    arrows: 5, goal: { type: 'clean', pass: 1 },
    tip: 'الأرنب يقفز ويغيّر اتجاهه فجأة. انتظر قفزة منتظمة وصوّب أمامه، والطاقة اللازمة له قليلة فيكفي أي قوس.' },
  { id: 9, title: 'الغزال المُقبل', setup: { target: 'deer', distance: 40, motion: 'approaching', targetSpeed: 2, windSpeed: 1, windFrom: 270, gust: false },
    arrows: 3, goal: { type: 'clean', pass: 1 },
    tip: 'الغزال المقبل يقترب أثناء طيران السهم فيبدو المقتل أصغر من الأمام. صوّب أخفض قليلاً، والأفضل أن تنتظره حتى يقترب.' },
  { id: 10, title: 'الحبارى', setup: { target: 'houbara', distance: 30, motion: 'receding', targetSpeed: 1.5, windSpeed: 2, windFrom: 90, gust: true },
    arrows: 4, goal: { type: 'clean', pass: 1 },
    tip: 'الحبارى تمشي مبتعدة، وإن أخطأتها قريباً طارت. السهم الأول هو الأهم، فخذ وقتك فيه.' },
  { id: 11, title: 'الطائر في الجو', setup: { target: 'bird', distance: 25, motion: 'crossing', targetSpeed: 6, windSpeed: 1, windFrom: 90, gust: false },
    arrows: 6, goal: { type: 'clean', pass: 1 },
    tip: 'الطائر أسرع الأهداف. تابعه بالقوس وأطلق وأنت تتحرك معه، وصوّب أمامه بجسمين أو ثلاثة.' },
  { id: 12, title: 'المسافة الأولمبية', setup: { target: 'face', distance: 70, motion: 'static', windSpeed: 3, windFrom: 45, gust: true },
    arrows: 6, goal: { type: 'avg', pass: 5 },
    tip: 'على 70 م يطير السهم أكثر من ثانية، فيتضاعف أثر الريح والسحب الناقص. ثبات السحب هنا أهم من أي شيء.' },
];

/** 0–3 stars for a finished lesson. */
export function starsFor(lesson, result) {
  const { type, pass } = lesson.goal;
  if (type === 'avg') {
    const avg = result.total / lesson.arrows;
    return avg >= Math.min(10, pass + 3) ? 3 : avg >= pass + 1.5 ? 2 : avg >= pass ? 1 : 0;
  }
  const c = result.clean;
  return c >= lesson.arrows ? 3 : c >= pass + 1 ? 2 : c >= pass ? 1 : 0;
}
