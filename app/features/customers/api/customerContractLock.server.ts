import type { Prisma } from '../../../../generated/prisma/client';

/** 계약취소, 환불, 조정 수임료, 재수임 처리를 고객 단위로 순서대로 실행한다. */
export async function lockCustomerContract(
  tx: Prisma.TransactionClient,
  customerId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM customers WHERE id = ${customerId}::uuid FOR NO KEY UPDATE`;
}

export async function readPreviousContractRefunds(
  db: Prisma.TransactionClient,
  customerId: string,
): Promise<number> {
  const result = await db.customerContractCancellation.aggregate({
    where: { customerCase: { customerId } },
    _sum: { refundedAmount: true },
  });
  return result._sum.refundedAmount ?? 0;
}
