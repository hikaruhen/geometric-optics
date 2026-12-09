/**
 * Pure quiz engine for Geometric Optics self-assessment.
 * Zero DOM dependencies. Supports 3 freely accessible challenge levels and 3 question types:
 *   1. 'concept' : observe optical element + object, choose image position & properties
 *   2. 'drag'    : drag object on optical bench to achieve target image properties
 *   3. 'reverse' : observe object + resulting image, identify the hidden optical element
 */

import {
  ELEMENT_META,
  ELEMENT_TYPES,
  computeImage,
  isLensElement,
} from './optics.js';
import { computePinholeState } from './pinhole.js';

export const QUIZ_TYPES = Object.freeze({
  CONCEPT: 'concept',
  DRAG: 'drag',
  REVERSE: 'reverse',
  CHOICE: 'choice',
  PINHOLE_DRAG: 'pinhole-drag',
});

/**
 * Pure Fisher-Yates choice shuffler (never mutates input array).
 */
export function shuffleChoices(choices, rng = Math.random) {
  const arr = choices.map((c) => ({ ...c }));
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Two-stage tiered hint resolver:
 *   wrongAttempts === 0 -> null
 *   wrongAttempts === 1 -> Stage 1 gentle guiding prompt (does not spoil answer)
 *   wrongAttempts >= 2  -> Stage 2 full principle hint
 */
export function getQuizHintForAttempts(question, wrongAttempts) {
  if (!question || !wrongAttempts || wrongAttempts <= 0) return null;
  if (wrongAttempts === 1) {
    return {
      stage: 1,
      label: '思考引導',
      text: question.hint1 || question.hint || '',
    };
  }
  return {
    stage: 2,
    label: '完整提示',
    text: question.hint2 || question.hint || '',
  };
}

export const LENS_POSITION_CHOICES = Object.freeze([
  { code: 'opp-between', label: '異側焦點與二倍焦距間 (F~2F)' },
  { code: 'opp-eq2f', label: '異側二倍焦距上 (= 2F)' },
  { code: 'opp-gt2f', label: '異側二倍焦距外 (> 2F)' },
  { code: 'same-behind-object', label: '同側物體後方' },
  { code: 'same-ltf', label: '同側焦點內 (< F)' },
  { code: 'infinity', label: '無窮遠（不成像）' },
]);

export const MIRROR_POSITION_CHOICES = Object.freeze([
  { code: 'front-between', label: '鏡前焦點與二倍焦距間 (F~2F)' },
  { code: 'front-eq2f', label: '鏡前二倍焦距上 (= 2F)' },
  { code: 'front-gt2f', label: '鏡前二倍焦距外 (> 2F)' },
  { code: 'behind-magnified', label: '鏡後（較物距遠）' },
  { code: 'behind-ltf', label: '鏡後焦點內 (< F)' },
  { code: 'behind-equal', label: '鏡後與物等距' },
  { code: 'infinity', label: '無窮遠（不成像）' },
]);

export const PROPERTY_CHOICES = Object.freeze([
  { code: 'inverted-diminished-real', label: '倒立縮小實像' },
  { code: 'inverted-equal-real', label: '倒立等大實像' },
  { code: 'inverted-magnified-real', label: '倒立放大實像' },
  { code: 'upright-magnified-virtual', label: '正立放大虛像' },
  { code: 'upright-diminished-virtual', label: '正立縮小虛像' },
  { code: 'upright-equal-virtual', label: '正立等大虛像' },
  { code: 'no-image', label: '平行光不成像' },
]);

export const ELEMENT_CHOICES = Object.freeze([
  { code: ELEMENT_TYPES.CONVEX_LENS, label: '凸透鏡' },
  { code: ELEMENT_TYPES.CONCAVE_LENS, label: '凹透鏡' },
  { code: ELEMENT_TYPES.CONCAVE_MIRROR, label: '凹面鏡' },
  { code: ELEMENT_TYPES.CONVEX_MIRROR, label: '凸面鏡' },
  { code: ELEMENT_TYPES.PLANE_MIRROR, label: '平面鏡' },
]);

export const QUIZ_LEVELS = Object.freeze([
  {
    id: 'level-1',
    title: '關卡 1：透鏡入門',
    subtitle: '凸透鏡與凹透鏡成像規律、實作操作與反推',
    badge: '透鏡',
    questions: [
      {
        id: 'l1-q1',
        type: QUIZ_TYPES.CONCEPT,
        elementType: ELEMENT_TYPES.CONVEX_LENS,
        focalMag: 75,
        objectX: -195, // > 2F
        objectY: 54,
        objectKind: 'candle',
        prompt: '蠟燭位於凸透鏡的「二倍焦距外 (> 2F)」，請選出正確的成像位置與成像性質。',
        hint1: '先在腦中畫「平行主軸→過異側 F」與「過鏡心直線」兩條光線，想想它們會在鏡的哪一側、哪個區間交會？',
        hint2: '凸透鏡在物距大於 2F 時，折射光會在異側 F 與 2F 之間交會，成像會比原物小且上下顛倒。',
        hint: '凸透鏡在物距大於 2F 時，折射光會在異側 F 與 2F 之間交會，成像會比原物小且上下顛倒。',
      },
      {
        id: 'l1-q2',
        type: QUIZ_TYPES.DRAG,
        elementType: ELEMENT_TYPES.CONVEX_LENS,
        focalMag: 70,
        initialObjectX: -210,
        objectY: 48,
        objectKind: 'arrow',
        targetPropertyCode: 'inverted-magnified-real',
        prompt: '請在舞台上拖曳箭頭，讓凸透鏡產生「倒立放大實像」。',
        hint1: '試著回想：物體越靠近焦點 F（仍在 F 外側），異側的實像會變大還是變小？',
        hint2: '想讓凸透鏡成倒立放大實像，需將物體移到焦點 F 與二倍焦距 2F 之間。',
        hint: '想讓凸透鏡成倒立放大實像，需將物體移到焦點 F 與二倍焦距 2F 之間。',
      },
      {
        id: 'l1-q3',
        type: QUIZ_TYPES.CONCEPT,
        elementType: ELEMENT_TYPES.CONCAVE_LENS,
        focalMag: 80,
        objectX: -135,
        objectY: 54,
        objectKind: 'penguin',
        prompt: '企鵝位於凹透鏡前方，請選出正確的成像位置與成像性質。',
        hint1: '凹透鏡會讓通過的光線發散，發散後的出射光會在哪一側以「反向延長線」交會？',
        hint2: '凹透鏡具有發散光線的特性，無論物體在哪裡，延長線一律交會於同側焦點內。',
        hint: '凹透鏡具有發散光線的特性，無論物體在哪裡，延長線一律交會於同側焦點內。',
      },
      {
        id: 'l1-q4',
        type: QUIZ_TYPES.DRAG,
        elementType: ELEMENT_TYPES.CONVEX_LENS,
        focalMag: 80,
        initialObjectX: -195,
        objectY: 46,
        objectKind: 'candle',
        targetPropertyCode: 'upright-magnified-virtual',
        prompt: '請拖曳蠟燭，讓凸透鏡發揮放大鏡效果，產生「正立放大虛像」。',
        hint1: '平常拿放大鏡看字時，需要把物體放在離鏡片很近還是很遠的地方？跨過哪一個標記點？',
        hint2: '當物體放進凸透鏡的焦點內 (< F) 時，折射光發散，其反向延長線會在同側形成正立放大虛像。',
        hint: '當物體放進凸透鏡的焦點內 (< F) 時，折射光發散，其反向延長線會在同側形成正立放大虛像。',
      },
      {
        id: 'l1-q5',
        type: QUIZ_TYPES.REVERSE,
        elementType: ELEMENT_TYPES.CONCAVE_LENS,
        focalMag: 80,
        objectX: -150,
        objectY: 56,
        objectKind: 'arrow',
        prompt: '觀察物體與成像的位置、大小與虛實，判斷中央遮罩內是哪一種光學元件？',
        hint1: '先看像落在物體的「同側」還是「對側」，再看像比物體大還是小、是實像還是虛像。',
        hint2: '成像位於物體「同側」且為「正立縮小虛像」，這是發散透鏡（凹透鏡）的獨有特徵。',
        hint: '成像位於物體「同側」且為「正立縮小虛像」，這是發散透鏡的獨有特徵。',
      },
      {
        id: 'l1-q6',
        type: QUIZ_TYPES.CONCEPT,
        elementType: ELEMENT_TYPES.CONVEX_LENS,
        focalMag: 80,
        objectX: -80, // = F
        objectY: 52,
        objectKind: 'candle',
        prompt: '蠟燭正好放在凸透鏡的「焦點上 (= F)」，請判斷此時的成像位置與性質。',
        hint1: '想想手電筒燈泡放在焦點上時，通過凸透鏡射出的光線方向彼此有什麼關係？',
        hint2: '從焦點發出的光經凸透鏡折射後會變為互相平行的光線，彼此不會交會。',
        hint: '從焦點發出的光經凸透鏡折射後會變為互相平行的光線，彼此不會交會。',
      },
    ],
  },
  {
    id: 'level-2',
    title: '關卡 2：面鏡進階',
    subtitle: '凹面鏡、凸面鏡與平面鏡反射成像對照',
    badge: '面鏡',
    questions: [
      {
        id: 'l2-q1',
        type: QUIZ_TYPES.CONCEPT,
        elementType: ELEMENT_TYPES.PLANE_MIRROR,
        focalMag: Infinity,
        objectX: -130,
        objectY: 54,
        objectKind: 'penguin',
        prompt: '企鵝站在平面鏡前方 130 cm 處，請選出正確的成像位置與性質。',
        hint1: '照鏡子時，鏡子裡的人離鏡面的距離與大小，和真實的自己相比有什麼關係？',
        hint2: '平面鏡會形成對稱於鏡面、大小完全相等的鏡後虛像。',
        hint: '平面鏡會形成對稱於鏡面、大小完全相等的鏡後虛像。',
      },
      {
        id: 'l2-q2',
        type: QUIZ_TYPES.CONCEPT,
        elementType: ELEMENT_TYPES.CONVEX_MIRROR,
        focalMag: 80,
        objectX: -155,
        objectY: 54,
        objectKind: 'candle',
        prompt: '蠟燭位於凸面鏡（如路口反光鏡）前方，請選出成像位置與性質。',
        hint1: '回想路口轉角的大圓凸面鏡，鏡子裡看到的車輛是放大還是縮小？正立還是倒立？',
        hint2: '凸面鏡發散反射光，因此總是形成位於鏡後焦點內的縮小正立虛像。',
        hint: '凸面鏡發散反射光，因此總是形成位於鏡後焦點內的縮小正立虛像。',
      },
      {
        id: 'l2-q3',
        type: QUIZ_TYPES.DRAG,
        elementType: ELEMENT_TYPES.CONCAVE_MIRROR,
        focalMag: 75,
        initialObjectX: -205,
        objectY: 46,
        objectKind: 'arrow',
        targetPropertyCode: 'upright-magnified-virtual',
        prompt: '請拖曳箭頭，使凹面鏡像化妝鏡一樣形成「正立放大虛像」。',
        hint1: '使用凹面化妝鏡看清毛孔時，臉要貼得很近還是離得很遠？應在 F 的哪一側？',
        hint2: '將物體移進凹面鏡的焦點內 (< F)，鏡後就會出現正立放大的虛像。',
        hint: '將物體移進凹面鏡的焦點內 (< F)，鏡後就會出現正立放大的虛像。',
      },
      {
        id: 'l2-q4',
        type: QUIZ_TYPES.CONCEPT,
        elementType: ELEMENT_TYPES.CONCAVE_MIRROR,
        focalMag: 75,
        objectX: -150, // = 2F
        objectY: 52,
        objectKind: 'arrow',
        prompt: '箭頭位於凹面鏡的「二倍焦距上 (= 2F，即曲率中心)」，請選出成像位置與性質。',
        hint1: '類比凸透鏡在 = 2F 處的成像大小與距離，但注意面鏡是「反射」回鏡前！',
        hint2: '物體放在凹面鏡的 2F 處時，反射光正好交會於鏡前同一位置，形成倒立等大實像。',
        hint: '物體放在凹面鏡的 2F 處時，反射光正好交會於鏡前同一位置，形成倒立等大實像。',
      },
      {
        id: 'l2-q5',
        type: QUIZ_TYPES.REVERSE,
        elementType: ELEMENT_TYPES.CONVEX_MIRROR,
        focalMag: 80,
        objectX: -140,
        objectY: 56,
        objectKind: 'penguin',
        prompt: '觀察企鵝與成像的位置與性質，判斷中央遮罩內隱藏的是哪一種光學元件？',
        hint1: '先確認這個縮小正立虛像是在物體的「同側」還是「對側（鏡後）」？',
        hint2: '像落在物體的「對側（鏡後）」，呈現「正立縮小虛像」，這是凸面鏡的獨有特徵。',
        hint: '像落在物體的「對側（鏡後）」，呈現「正立縮小虛像」，想一想透鏡或面鏡誰會這樣成像？',
      },
      {
        id: 'l2-q6',
        type: QUIZ_TYPES.DRAG,
        elementType: ELEMENT_TYPES.CONCAVE_MIRROR,
        focalMag: 70,
        initialObjectX: -45,
        objectY: 48,
        objectKind: 'candle',
        targetPropertyCode: 'inverted-diminished-real',
        prompt: '請拖曳蠟燭，使凹面鏡在鏡前形成「倒立縮小實像」。',
        hint1: '凹面鏡與凸透鏡同屬會聚元件，物體要拉遠還是拉近，才會形成「縮小」的實像？',
        hint2: '將物體拉到凹面鏡二倍焦距外 (> 2F)，鏡前 F~2F 間即會形成倒立縮小實像。',
        hint: '將物體拉到凹面鏡二倍焦距外 (> 2F)，鏡前 F~2F 間即會形成倒立縮小實像。',
      },
    ],
  },
  {
    id: 'level-3',
    title: '關卡 3：綜合應用',
    subtitle: '透鏡與面鏡混合挑戰、等大與不成像邊界判別',
    badge: '綜合',
    questions: [
      {
        id: 'l3-q1',
        type: QUIZ_TYPES.REVERSE,
        elementType: ELEMENT_TYPES.CONVEX_LENS,
        focalMag: 70,
        objectX: -105,
        objectY: 44,
        objectKind: 'candle',
        prompt: '請觀察舞台上蠟燭與成像的相對位置、正倒與大小，判斷中央遮罩內是哪一種光學元件？',
        hint1: '看到「倒立實像」代表元件會聚光線；再看實像在同側還是異側，就能區分透鏡與面鏡！',
        hint2: '實像出現在物體的「異側」，代表光線穿透元件並會聚，即為凸透鏡。',
        hint: '實像出現在物體的「異側」，代表光線穿透元件並會聚。',
      },
      {
        id: 'l3-q2',
        type: QUIZ_TYPES.DRAG,
        elementType: ELEMENT_TYPES.CONVEX_LENS,
        focalMag: 75,
        initialObjectX: -225,
        objectY: 48,
        objectKind: 'arrow',
        targetPropertyCode: 'inverted-equal-real',
        prompt: '請精準拖曳箭頭，使凸透鏡產生「倒立等大實像」。',
        hint1: '縮小實像與放大實像之間有一個剛好「物像等大」的關鍵刻度點，找找看它在哪裡？',
        hint2: '凸透鏡唯有物體位於二倍焦距 (= 2F) 上時，像與物才會等大。',
        hint: '凸透鏡唯有物體位於二倍焦距 (= 2F) 上時，像與物才會等大。',
      },
      {
        id: 'l3-q3',
        type: QUIZ_TYPES.REVERSE,
        elementType: ELEMENT_TYPES.CONCAVE_MIRROR,
        focalMag: 70,
        objectX: -185,
        objectY: 54,
        objectKind: 'arrow',
        prompt: '比較舞台上箭頭與成像的位置及正倒大小，推測中央遮罩內隱藏的是哪一種光學元件？',
        hint1: '這個倒立實像出現在物體的同一側，代表光線是穿透過去還是反射回來？',
        hint2: '實像與物體位在「同一側（鏡前）」，表示光線是經由凹面鏡反射會聚而成。',
        hint: '實像與物體位在「同一側（鏡前）」，表示光線是經由反射會聚而成。',
      },
      {
        id: 'l3-q4',
        type: QUIZ_TYPES.CONCEPT,
        elementType: ELEMENT_TYPES.CONCAVE_MIRROR,
        focalMag: 75,
        objectX: -110, // F ~ 2F
        objectY: 44,
        objectKind: 'candle',
        prompt: '蠟燭位於凹面鏡的「焦點與二倍焦距之間 (F~2F)」，請判斷成像位置與性質。',
        hint1: '凹面鏡屬於會聚元件，物體在 F~2F 之間時，反射光交會於鏡前何處？像比物大還是小？',
        hint2: '在凹面鏡 F~2F 之間，反射光會聚在鏡前 2F 之外，形成放大倒立實像。',
        hint: '在凹面鏡 F~2F 之間，反射光會聚在鏡前 2F 之外，形成放大倒立實像。',
      },
      {
        id: 'l3-q5',
        type: QUIZ_TYPES.REVERSE,
        elementType: ELEMENT_TYPES.PLANE_MIRROR,
        focalMag: Infinity,
        objectX: -120,
        objectY: 56,
        objectKind: 'penguin',
        prompt: '請觀察企鵝與成像的距離、面向與大小，判斷中央遮罩內是什麼光學元件？',
        hint1: '比一比物體與成像到中央線的距離、高度，以及企鵝的左右面向！',
        hint2: '像與物等距、等大且左右相反的正立虛像，是平面鏡最經典的性質。',
        hint: '像與物等距、等大且為正立虛像，是平面鏡最經典的性質。',
      },
      {
        id: 'l3-q6',
        type: QUIZ_TYPES.DRAG,
        elementType: ELEMENT_TYPES.CONVEX_LENS,
        focalMag: 80,
        initialObjectX: -185,
        objectY: 48,
        objectKind: 'candle',
        targetPropertyCode: 'no-image',
        prompt: '請拖曳蠟燭，讓凸透鏡出射光呈現「平行光不成像」狀態。',
        hint1: '凸透鏡實像與虛像的分界點在哪一個標記位置？光從該點射出會怎麼走？',
        hint2: '將光源或物體放到凸透鏡的焦點 (= F) 上，折射光就會變成平行光。',
        hint: '將光源或物體放到凸透鏡的焦點 (= F) 上，折射光就會變成平行光。',
      },
      {
        id: 'l3-q7',
        type: QUIZ_TYPES.REVERSE,
        elementType: ELEMENT_TYPES.CONVEX_LENS,
        focalMag: 85,
        objectX: -48,
        objectY: 40,
        objectKind: 'penguin',
        prompt: '請觀察企鵝與成像的同側／對側關係及放大情形，判斷中央遮罩內是哪一種元件？',
        hint1: '同為「正立放大虛像」，請比較凸透鏡（同側）與凹面鏡（鏡後對側）的成像位置差異。',
        hint2: '同側放大虛像是凸透鏡（放大鏡）的效果；若為凹面鏡，虛像會出現在鏡後（對側）。',
        hint: '同側放大虛像是放大鏡的效果；若為凹面鏡，虛像會出現在鏡後（對側）。',
      },
      {
        id: 'l3-q8',
        type: QUIZ_TYPES.REVERSE,
        elementType: ELEMENT_TYPES.CONCAVE_MIRROR,
        focalMag: 85,
        objectX: -48,
        objectY: 40,
        objectKind: 'candle',
        prompt: '請觀察蠟燭與成像的相對位置、大小與虛實樣式，判斷中央遮罩內是什麼光學元件？',
        hint1: '這個虛像在「鏡後（對側）」且比原物「放大」，哪一種面鏡能產生放大虛像？',
        hint2: '在鏡後（對側）產生「放大」的正立虛像，唯有凹面鏡（物體於焦點內）辦得到。',
        hint: '在鏡後（對側）產生「放大」的正立虛像，唯有凹面鏡（物體於焦點內）辦得到。',
      },
    ],
  },
  {
    id: 'level-4',
    title: '關卡 4：針孔與折射',
    subtitle: '針孔成像原理、相似三角形實作、折射偏折、全反射與水中視深',
    badge: '針孔／折射',
    questions: [
      {
        id: 'l4-q1',
        type: QUIZ_TYPES.CHOICE,
        domain: 'pinhole',
        sceneSpec: {
          objectX: -200,
          pinholeX: -20,
          screenX: 150,
          objectHeight: 54,
          apertureD: 4,
          holeShape: 'triangle',
          holeMode: 'single',
          objectKind: 'f-letter',
        },
        prompt: '不對稱的「F」字光源透過「極小的三角形針孔」成像在紙屏上，紙屏正面會看到什麼形狀？',
        choices: [
          { code: 'inv-lr-f', label: '上下顛倒且左右相反的 F 字實像' },
          { code: 'tri-spot', label: '倒立的三角形亮斑' },
          { code: 'inv-only-f', label: '上下顛倒但左右不變的 F 字實像' },
          { code: 'upright-f', label: '正立的 F 字虛像' },
        ],
        correctCode: 'inv-lr-f',
        hint1: '想一想：當針孔很小時，紙屏上的像是反映「光源形狀」還是「孔的形狀」？直線穿過小孔時上下左右會怎麼變？',
        hint2: '小孔成像的形狀取決於「物體形狀」而非孔的形狀；光線直進穿過小孔會同時上下與左右交錯。',
        hint: '小孔成像的形狀取決於「物體形狀」而非孔的形狀；光線直進穿過小孔會同時上下與左右交錯。',
      },
      {
        id: 'l4-q2',
        type: QUIZ_TYPES.PINHOLE_DRAG,
        domain: 'pinhole',
        sceneSpec: {
          objectX: -180,
          pinholeX: -40, // u = 140 cm
          initialScreenX: 30, // initial v = 70 cm (0.5x)
          objectHeight: 52,
          apertureD: 4,
          holeShape: 'circle',
          holeMode: 'single',
          objectKind: 'candle',
        },
        targetMagnification: 1.0,
        toleranceCm: 12,
        prompt: '目前物距 u = 140 cm，請在舞台上拖曳右側「紙屏」，使針孔成像與原物「等大（1.0×）」。',
        hint1: '觀察物體到針孔、針孔到紙屏所圍成的兩個相似三角形：要讓像高＝物高，像距 v 應和物距 u 有什麼關係？',
        hint2: '由相似三角形可知：放大率 = 像距 v ÷ 物距 u，想成等大實像須讓像距 v 等於物距 u（140 cm）。',
        hint: '由相似三角形可知：放大率 = 像距 v ÷ 物距 u，想成等大實像須讓像距 v 等於物距 u（140 cm）。',
      },
      {
        id: 'l4-q3',
        type: QUIZ_TYPES.CHOICE,
        domain: 'refraction',
        sceneSpec: { n1: 1.0, n2: 1.33, incidentDeg: 50 },
        prompt: '雷射光由空氣（n = 1.00）斜射進入水中（n = 1.33），折射光的速度與偏折方向如何？',
        choices: [
          { code: 'slower-toward', label: '光速變慢，折射光偏向法線（θ₂ < θ₁）' },
          { code: 'slower-away', label: '光速變慢，折射光偏離法線（θ₂ > θ₁）' },
          { code: 'faster-away', label: '光速變快，折射光偏離法線（θ₂ > θ₁）' },
          { code: 'straight', label: '光速不變，直線前進不偏折' },
        ],
        correctCode: 'slower-toward',
        hint1: '比較空氣與水的折射率 n（v = c / n），先判斷光進水後變快還是變慢，再回想快慢介質的偏折方向。',
        hint2: '水比空氣光密（折射率較大），光由快介質進入慢介質時會偏向法線（θ₂ < θ₁）。',
        hint: '水比空氣光密（折射率較大），光由快介質進入慢介質時會偏向法線。',
      },
      {
        id: 'l4-q4',
        type: QUIZ_TYPES.CHOICE,
        domain: 'refraction',
        sceneSpec: { n1: 1.33, n2: 1.0, incidentDeg: 35 },
        prompt: '雷射光由水中（n = 1.33）以 35° 斜射入空氣（n = 1.00），進入空氣後光線會如何偏折？',
        choices: [
          { code: 'faster-away', label: '光速變快，折射光偏離法線（θ₂ > θ₁）' },
          { code: 'faster-toward', label: '光速變快，折射光偏向法線（θ₂ < θ₁）' },
          { code: 'tir', label: '直接發生全反射，沒有折射光' },
          { code: 'equal', label: '折射角與入射角永遠相等' },
        ],
        correctCode: 'faster-away',
        hint1: '這次光由水（慢）進入空氣（快），先確認 35° 是否超過水對空氣的臨界角，再判斷偏折方向。',
        hint2: '水對空氣的臨界角約為 48.8°，35° 小於臨界角，光由慢介質進入快介質會偏離法線（θ₂ > θ₁）。',
        hint: '水對空氣的臨界角約為 48.8°，35° 小於臨界角，光由慢介質進入快介質會偏離法線。',
      },
      {
        id: 'l4-q5',
        type: QUIZ_TYPES.CHOICE,
        domain: 'refraction',
        sceneSpec: { n1: 1.5, n2: 1.0, incidentDeg: 55 },
        prompt: '雷射光由玻璃（n = 1.50，臨界角約 41.8°）以 55° 射向空氣（n = 1.00），會發生什麼現象？',
        choices: [
          { code: 'tir', label: '發生全反射：無折射光，100% 反射回玻璃' },
          { code: 'toward', label: '偏向法線折射進入空氣' },
          { code: 'along', label: '折射光平行於玻璃內部前進' },
          { code: 'absorb', label: '光線被交界面完全吸收' },
        ],
        correctCode: 'tir',
        hint1: '注意入射介質是光密的玻璃、射向光疏的空氣，且入射角 55° 與臨界角 41.8° 相比如何？',
        hint2: '當光由光密介質射向光疏介質，且入射角大於臨界角時，會發生全反射（無折射光，100% 反射）。',
        hint: '當光由光密介質射向光疏介質，且入射角大於臨界角時，會發生全反射。',
      },
      {
        id: 'l4-q6',
        type: QUIZ_TYPES.CHOICE,
        domain: 'apparent-depth',
        sceneSpec: { fishX: -55, fishDepth: 95, eyeX: 55, eyeHeight: 105, nAir: 1.0, nWater: 1.33 },
        prompt: '在岸上斜看水中的魚時，魚的視覺位置（視深）與實際位置相比為何？',
        choices: [
          { code: 'shallower', label: '看起來較淺（虛像上移），若要瞄準須往更深處' },
          { code: 'deeper', label: '看起來較深（虛像下移），若要瞄準須往較淺處' },
          { code: 'same', label: '深度完全不變，看到的即為實際位置' },
          { code: 'inverted', label: '會看到上下顛倒的實像魚' },
        ],
        correctCode: 'shallower',
        hint1: '試著從水中的魚畫出光線射向水面再進入空氣：進入空氣後偏離法線，逆向直線延長會交在較淺還是較深處？',
        hint2: '魚發出的光由水射入空氣會「偏離法線」，人眼逆向延長折射光所看到的虛像位置會上移變淺。',
        hint: '魚發出的光由水射入空氣會「偏離法線」，人眼逆向延長折射光所看到的虛像位置會上移變淺。',
      },
    ],
  },
  {
    id: 'level-5',
    title: '關卡 5：色散與光色',
    subtitle: '三稜鏡色散、單色光、光三原色混色與濾光片／紅花綠葉應用',
    badge: '色散／光色',
    questions: [
      {
        id: 'l5-q1',
        type: QUIZ_TYPES.CHOICE,
        domain: 'prism',
        sceneSpec: {
          shape: 'prism',
          lightMode: 'white',
          materialId: 'glass',
          laserY: -20,
          laserAngleDeg: 16,
          block1: { cx: -20, cy: 36, angleDeg: 0 },
        },
        prompt: '白光通過玻璃三稜鏡發生色散，紅光與紫光在玻璃中的速率與偏折程度比較為何？',
        choices: [
          { code: 'red-fast-less', label: '紅光速率較快、偏折最小；紫光速率較慢、偏折最大' },
          { code: 'red-slow-more', label: '紅光速率較慢、偏折最大；紫光速率較快、偏折最小' },
          { code: 'same-speed', label: '兩者速率相同，只有顏色不同' },
          { code: 'no-bend', label: '白光經三稜鏡不會偏折，只會染色' },
        ],
        correctCode: 'red-fast-less',
        hint1: '回想彩虹七色出射時，最靠近原本方向（偏折較小）的是紅光還是紫光？折射率越大速率越快還是越慢？',
        hint2: '紫光在玻璃中的折射率最大、速率最慢，因此經兩次折射後的總偏折角最大；紅光相反。',
        hint: '紫光在玻璃中的折射率最大、速率最慢，因此經兩次折射後的總偏折角最大；紅光相反。',
      },
      {
        id: 'l5-q2',
        type: QUIZ_TYPES.CHOICE,
        domain: 'prism',
        sceneSpec: {
          shape: 'prism',
          lightMode: 'mono',
          wavelengthNm: 530,
          materialId: 'glass',
          laserY: -20,
          laserAngleDeg: 16,
          block1: { cx: -20, cy: 36, angleDeg: 0 },
        },
        prompt: '若將單一波長的「綠色雷射光（530nm）」射入三稜鏡，通過後會呈現什麼結果？',
        choices: [
          { code: 'bend-only', label: '會發生折射偏折，但不會色散成七色光' },
          { code: 'disperse', label: '仍會色散展開成紅橙黃綠藍靛紫' },
          { code: 'straight', label: '完全不偏折、直線穿過三稜鏡' },
          { code: 'disappear', label: '綠光會被三稜鏡完全吸收' },
        ],
        correctCode: 'bend-only',
        hint1: '先思考三稜鏡之所以會把白光分開成七色，是因為三稜鏡染色，還是原本白光本身含有多種色光？',
        hint2: '色散是因為白光由多種色光混合而成；單色光只含單一波長，只會偏折不會再分解出其他色光。',
        hint: '色散是因為白光由多種色光混合而成；單色光只含單一波長，只會偏折不會再分解出其他色光。',
      },
      {
        id: 'l5-q3',
        type: QUIZ_TYPES.CHOICE,
        domain: 'color-mix',
        sceneSpec: { r: 1, g: 1, b: 0 },
        prompt: '將等強度的「紅光（R）」與「綠光（G）」同時投射於白色幕布重疊，會混合成什麼色光？',
        choices: [
          { code: 'yellow', label: '黃光（R + G）' },
          { code: 'cyan', label: '青光（G + B）' },
          { code: 'magenta', label: '洋紅光（R + B）' },
          { code: 'black', label: '黑色（互相抵消）' },
        ],
        correctCode: 'yellow',
        hint1: '注意這是「色光的加法混色」（和顏料混色不同），螢幕顯示黃色時是亮起哪兩種原色光？',
        hint2: '光的三原色為紅、綠、藍（加法混色）：紅＋綠＝黃、綠＋藍＝青、紅＋藍＝洋紅、三色等量＝白。',
        hint: '光的三原色為紅、綠、藍（加法混色）：紅＋綠＝黃、綠＋藍＝青、紅＋藍＝洋紅、三色等量＝白。',
      },
      {
        id: 'l5-q4',
        type: QUIZ_TYPES.CHOICE,
        domain: 'color-filter',
        sceneSpec: { lightId: 'white', filter1Id: 'red', filter2Enabled: true, filter2Id: 'green', objectMode: 'card', cardColorId: 'white' },
        prompt: '白光依序通過「紅濾光片」與「綠濾光片」兩片玻璃紙後，會有色光通過嗎？',
        choices: [
          { code: 'black', label: '完全無光通過（呈黑色）' },
          { code: 'yellow', label: '會透出黃光' },
          { code: 'green', label: '只會透出綠光' },
          { code: 'white', label: '白光不受影響全部通過' },
        ],
        correctCode: 'black',
        hint1: '分兩步追蹤：白光先穿過紅濾光片後，只剩下什麼光？這道光碰到只准綠光通過的綠濾光片會怎樣？',
        hint2: '紅濾光片只讓紅光（R）通過；接著紅光碰到只讓綠光（G）通過的綠濾光片會全數被吸收，故無光通過。',
        hint: '紅濾光片只讓紅光（R）通過；接著紅光碰到只讓綠光（G）通過的綠濾光片會全數被吸收。',
      },
      {
        id: 'l5-q5',
        type: QUIZ_TYPES.CHOICE,
        domain: 'color-filter',
        sceneSpec: { lightId: 'green', filter1Id: 'none', filter2Enabled: false, filter2Id: 'none', objectMode: 'flower' },
        prompt: '在純「綠光（G）」照射下，白底上的「紅花綠葉」人眼分別會看到什麼顏色？',
        choices: [
          { code: 'black-green-green', label: '黑花、綠葉、綠底' },
          { code: 'red-green-white', label: '紅花、綠葉、白底' },
          { code: 'yellow-green-green', label: '黃花、綠葉、綠底' },
          { code: 'black-black-green', label: '黑花、黑葉、綠底' },
        ],
        correctCode: 'black-green-green',
        hint1: '不透明物體只反射與自己同色的光：現在入射光只有「綠光」，紅花、綠葉、白紙各自能反射綠光嗎？',
        hint2: '紅花只反射紅光、會吸收綠光，故呈現黑色；綠葉與白底皆能反射綠光，故呈現綠色。',
        hint: '紅花只反射紅光、會吸收綠光，故呈現黑色；綠葉與白底皆能反射綠光，故呈現綠色。',
      },
      {
        id: 'l5-q6',
        type: QUIZ_TYPES.CHOICE,
        domain: 'color-filter',
        sceneSpec: { lightId: 'yellow', filter1Id: 'none', filter2Enabled: false, filter2Id: 'none', objectMode: 'flower' },
        prompt: '在「黃光（紅＋綠，RG）」照射下，白底上的「紅花綠葉」人眼分別會看到什麼顏色？',
        choices: [
          { code: 'red-green-yellow', label: '紅花、綠葉、黃底' },
          { code: 'black-green-yellow', label: '黑花、綠葉、黃底' },
          { code: 'yellow-yellow-yellow', label: '黃花、黃葉、黃底' },
          { code: 'red-black-white', label: '紅花、黑葉、白底' },
        ],
        correctCode: 'red-green-yellow',
        hint1: '先把黃光拆解成「紅光 R＋綠光 G」兩成分，再逐一檢查紅花、綠葉與白底分別會反射哪些成分！',
        hint2: '黃光同時含有紅光（R）與綠光（G）：紅花反射 R 呈紅色、綠葉反射 G 呈綠色、白底反射 RG 呈黃色。',
        hint: '黃光同時含有紅光（R）與綠光（G）：紅花反射 R 呈紅色、綠葉反射 G 呈綠色、白底反射 RG 呈黃色。',
      },
    ],
  },
]);

export function getLevelById(levelId) {
  return QUIZ_LEVELS.find((lvl) => lvl.id === levelId) || QUIZ_LEVELS[0];
}

export function getSignedFocalForQuestion(question) {
  const meta = ELEMENT_META[question.elementType];
  if (meta.isPlane || !Number.isFinite(question.focalMag)) return Infinity;
  return meta.converging ? question.focalMag : -question.focalMag;
}

export function getPositionChoicesForElement(elementType) {
  return isLensElement(elementType) ? LENS_POSITION_CHOICES : MIRROR_POSITION_CHOICES;
}

/**
 * Compute authoritative physics answer for a quiz question.
 */
export function evaluateQuestionPhysics(question, overrideObjectX = null) {
  const signedF = getSignedFocalForQuestion(question);
  const objectX =
    overrideObjectX !== null
      ? overrideObjectX
      : question.type === QUIZ_TYPES.DRAG
        ? question.initialObjectX
        : question.objectX;

  return computeImage({
    elementType: question.elementType,
    signedF,
    objectX,
    objectY: question.objectY,
    diameter: 100,
  });
}

/**
 * Grade a student submission against the pure physics engine.
 */
export function gradeQuestion(question, submission) {
  if (question.type === QUIZ_TYPES.CONCEPT) {
    const expected = evaluateQuestionPhysics(question);
    const posCorrect = submission?.positionCode === expected.imagePosition.code;
    const propCorrect = submission?.propertyCode === expected.properties.code;
    const isCorrect = posCorrect && propCorrect;

    let feedback;
    if (isCorrect) {
      feedback = `答對了！成像位於「${expected.imagePosition.label}」，性質為「${expected.properties.label}」。`;
    } else if (posCorrect && !propCorrect) {
      feedback = '成像位置答對了，但成像性質有誤！請看提示再試一次。';
    } else if (!posCorrect && propCorrect) {
      feedback = '成像性質答對了，但成像位置有誤！請看提示再試一次。';
    } else {
      feedback = '成像位置與性質皆尚未正確，建議參考提示並思考光線如何偏折或反射。';
    }

    return {
      isCorrect,
      posCorrect,
      propCorrect,
      expectedPositionCode: expected.imagePosition.code,
      expectedPropertyCode: expected.properties.code,
      expectedResult: expected,
      feedback,
    };
  }

  if (question.type === QUIZ_TYPES.DRAG) {
    const submittedX = submission?.objectX;
    if (typeof submittedX !== 'number' || !Number.isFinite(submittedX)) {
      return {
        isCorrect: false,
        feedback: '請先拖曳物體到目標位置再送出。',
        actualResult: null,
      };
    }

    const signedF = getSignedFocalForQuestion(question);
    const p = Math.abs(submittedX);
    const f = question.focalMag;
    const actual = evaluateQuestionPhysics(question, submittedX);

    let isCorrect = false;
    if (question.targetPropertyCode === 'no-image') {
      // Generous touch-friendly tolerance around F for drag questions
      isCorrect = actual.properties.code === 'no-image' || Math.abs(p - f) <= 5;
    } else if (question.targetPropertyCode === 'inverted-equal-real') {
      // Generous touch-friendly tolerance around 2F for drag questions
      isCorrect =
        actual.properties.code === 'inverted-equal-real' || Math.abs(p - 2 * f) <= 6;
    } else {
      isCorrect = actual.properties.code === question.targetPropertyCode;
    }

    const targetMeta = PROPERTY_CHOICES.find((c) => c.code === question.targetPropertyCode);
    const targetLabel = targetMeta ? targetMeta.label : question.targetPropertyCode;
    const feedback = isCorrect
      ? `完美達成！目前物體位於「${actual.objectPosition.fullLabel}」，產生「${targetLabel}」。`
      : `目前物體在「${actual.objectPosition.fullLabel}」，成像為「${actual.properties.label}」，尚未符合「${targetLabel}」。`;

    return {
      isCorrect,
      actualResult: actual,
      feedback,
    };
  }

  if (question.type === QUIZ_TYPES.REVERSE) {
    const isCorrect = submission?.elementType === question.elementType;
    const expectedName = ELEMENT_META[question.elementType].name;
    const actual = evaluateQuestionPhysics(question);
    const feedback = isCorrect
      ? `判斷正確！這個光學元件正是「${expectedName}」，已展開完整光路供核對。`
      : '再想想看！請同時觀察成像在物體的同側還是對側，以及是實像還是虛像。';

    return {
      isCorrect,
      expectedElementType: question.elementType,
      actualResult: actual,
      feedback,
    };
  }

  if (question.type === QUIZ_TYPES.CHOICE) {
    const isCorrect = submission?.choiceCode === question.correctCode;
    const correctChoice = question.choices.find((c) => c.code === question.correctCode);
    const feedback = isCorrect
      ? `答對了！${correctChoice ? `正確結論為「${correctChoice.label}」，` : ''}已於舞台展開完整光路與現象驗證。`
      : '尚未正確，請先參考提示再重新思考光線行為！';
    return {
      isCorrect,
      expectedChoiceCode: question.correctCode,
      feedback,
    };
  }

  if (question.type === QUIZ_TYPES.PINHOLE_DRAG) {
    const submittedScreenX = submission?.screenX;
    if (typeof submittedScreenX !== 'number' || !Number.isFinite(submittedScreenX)) {
      return { isCorrect: false, feedback: '請先拖曳紙屏到目標位置再送出。' };
    }
    const spec = question.sceneSpec;
    const state = computePinholeState({
      ...spec,
      screenX: submittedScreenX,
    });
    const targetV = state.u * question.targetMagnification;
    const tol = question.toleranceCm ?? 12;
    const isCorrect = Math.abs(state.v - targetV) <= tol;
    const feedback = isCorrect
      ? `完美達成！像距 v = ${Math.round(state.v)} cm，與物距 u = ${Math.round(state.u)} cm 相等（放大率 ${state.magnification.toFixed(2)}×）。`
      : `目前像距 v = ${Math.round(state.v)} cm（放大率 ${state.magnification.toFixed(2)}×），尚未達到目標等大（v ≈ ${Math.round(targetV)} cm）。`;
    return {
      isCorrect,
      pinholeState: state,
      feedback,
    };
  }

  throw new Error(`Unsupported quiz question type: ${question.type}`);
}

/**
 * Compute star rating (1..3) based on first-try accuracy upon completing a level.
 */
export function computeStars(firstTryCorrect, totalQuestions) {
  if (totalQuestions <= 0) return 0;
  const ratio = firstTryCorrect / totalQuestions;
  if (ratio >= 0.9) return 3;
  if (ratio >= 0.65) return 2;
  return 1;
}
