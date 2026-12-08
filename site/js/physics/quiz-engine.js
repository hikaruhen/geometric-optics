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

export const QUIZ_TYPES = Object.freeze({
  CONCEPT: 'concept',
  DRAG: 'drag',
  REVERSE: 'reverse',
});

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
        hint: '在鏡後（對側）產生「放大」的正立虛像，唯有凹面鏡（物體於焦點內）辦得到。',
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
