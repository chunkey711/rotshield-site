import { Funnel } from '@/components/funnel/Funnel';
import { STEPS } from './steps';

// Рабочая цепочка на песочнице Paddle: квиз → /api/lead/ → чекаут → вебхук → письмо.
// Тексты тестовые; боевая воронка (#64) возьмёт тот же Funnel со своим массивом шагов.
export const metadata = {
  title: 'Funnel test',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <Funnel steps={STEPS} storageKey="rotshield.funnel.dev" />;
}
