export const TEST_PLAN_ID = 'teste_1_real';

export function getTestPlanEmails(): string[] {
  return (process.env.TEST_PLAN_EMAILS ?? 'marcelo.antonio.severo@gmail.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function canAccessTestPlan(email: string | null | undefined): boolean {
  if (!email) return false;
  return getTestPlanEmails().includes(email.trim().toLowerCase());
}
