import type { TransactionDto } from '@waregos/types'

export const METHOD_LABEL: Record<TransactionDto['paymentMethod'], string> = {
  CASH: 'Tunai',
  DEBT: 'Hutang',
  TRANSFER: 'Transfer',
  QRIS: 'QRIS',
}
