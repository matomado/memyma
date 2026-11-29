// 부위 골라 오늘 운동 추천 (Claude)
import { db, today, addDays, workoutsOf, GOAL } from './store.js';
import { claudeImageJSON } from './inbody.js';
import { myRoutine } from './gym.js';
import { setText, lastKg } from './routine.js';

export const REC_PARTS = ['가슴', '등', '하체', '엉덩이', '어깨', '팔', '복근', '전신'];

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['warning', 'summary', 'items', 'tips'],
  properties: {
    warning: { type: 'string' }, summary: { type: 'string' },
    tips: { type: 'array', items: { type: 'string' } },
    items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'part', 'sets', 'reps', 'detail'], properties: {
      name: { type: 'string' }, part: { type: 'string' }, sets: { type: 'number' }, reps: { type: 'string' }, detail: { type: 'string' } } } },
  },
};

function recentStrength() {
  const lines = [];
  for (let i = 1; i <= 7; i++) {
    const d = addDays(today(), -i);
    for (const w of workoutsOf(d)) {
      if (!['weight', 'pt'].includes(w.type)) continue;
      lines.push(`${d}(${i}일 전) ${w.type === 'pt' ? 'PT' : '웨이트'}${w.parts?.length ? ` 부위 ${w.parts.join('·')}` : ''}${w.sets?.length ? ` · ${w.sets.map((x) => `${x.name} ${setText(x)}`).join(' / ')}` : ''}`);
    }
  }
  return lines;
}

export async function recommendParts({ sample, apiKey, parts, minutes, note }) {
  const s = db.settings;
  const rec = recentStrength();
  const prompt = `당신은 다이어트 중인 사람의 헬스 트레이너입니다. 오늘(${today()}) "${parts.join(', ')}" 운동을 약 ${minutes}분 하고 싶대요. 오늘 할 운동을 짜 주세요.

[정보] 목적 ${(GOAL[s.goal] || GOAL.diet)[0]}, 성별 ${s.sex === 'male' ? '남성' : '여성'}
[헬스장 기구] ${(s.equipment || []).length ? s.equipment.join(', ') : '일반적인 헬스장'}
[평소 무분할 종목] ${myRoutine(s).map((x) => `${x.part}=${x.name}`).join(', ')}
[최근 7일 근력 운동]
${rec.length ? rec.join('\n') : '없음'}
[요청] ${note || '없음'}

규칙:
• 헬스장에 있는 기구로 할 수 있는 종목만. 고른 부위마다 1~3종목, 전체 ${minutes}분 안에(세트 사이 휴식 포함, 한 종목 5세트 ≈ 10분).
• 다이어트 중이면 무게 욕심 없이, 지금 무게 유지·반복수를 조금씩 늘리는 쪽. 처음 하는 종목은 가벼운 무게로 자세부터.
• 최근 1~2일 안에 같은 부위를 PT·웨이트로 했으면 warning 에 짧게 알려주고(예: "그제 PT에서 하체를 했어요"), 그 부위는 가볍게(세트 줄이기) 하거나 다른 부위를 제안. 문제 없으면 warning 은 빈 문자열.
• items: name(종목명, 한국에서 흔한 이름), part(고른 부위 중 하나), sets(숫자), reps(예: "10~12" 또는 "30초"), detail(기구·자세 포인트 한 줄).
• summary: 한 문장. tips: 0~2개, 짧게. 한국어.`;
  const out = sample
    ? await sample.json(prompt + '\n\n반드시 JSON 하나만 답하세요. 형식: {"warning": "", "summary": "...", "items": [{"name": "...", "part": "...", "sets": 4, "reps": "10~12", "detail": "..."}], "tips": ["..."]}', { modelTier: 'default' })
    : await claudeImageJSON(null, apiKey, prompt, SCHEMA);
  const items = (out?.items || []).filter((x) => x && x.name).slice(0, 10).map((x) => ({
    name: String(x.name).slice(0, 30), part: String(x.part || '').slice(0, 6),
    sets: Math.max(1, Math.min(8, Math.round(+x.sets) || 3)), reps: String(x.reps || '').slice(0, 12), detail: String(x.detail || '').slice(0, 80),
    lastKg: lastKg(x.name),
  }));
  return { warning: String(out?.warning || ''), summary: String(out?.summary || ''), tips: (out?.tips || []).filter((t) => typeof t === 'string').slice(0, 2), items, parts, minutes };
}
