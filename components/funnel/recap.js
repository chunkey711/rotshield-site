// Ответы человека подписями вариантов: на заставке «Analyzing…» и в «Your plan».
// ids задаёт и выбор вопросов, и порядок; без ids — все отвеченные по порядку.
export function recapRows(steps, answers, ids) {
  const questions = steps.filter((s) => s.type === 'question');
  const picked = ids ? ids.map((id) => questions.find((q) => q.id === id)).filter(Boolean) : questions;
  return picked
    .map((q) => ({
      id: q.id,
      label: q.summary ?? q.title,
      value: q.options.find((o) => o.key === answers[q.id])?.label,
    }))
    .filter((row) => row.value);
}
