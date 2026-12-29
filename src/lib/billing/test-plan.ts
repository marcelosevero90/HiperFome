export const TEST_PLAN_ID = 'teste_1_real';

const DEFAULT_TEST_PLAN_EMAILS = [
  'marcelo.antonio.severo@gmail.com',
  'fmstecnoinfo@gmail.com',
];

export function getTestPlanEmails(): string[] {
  const fromEnv = (process.env.TEST_PLAN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_TEST_PLAN_EMAILS, ...fromEnv]));
}

export function canAccessTestPlan(email: string | null | undefined): boolean {
  if (!email) return false;
  return getTestPlanEmails().includes(email.trim().toLowerCase());
}
