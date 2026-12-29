import { useState } from 'react';

import { Button } from '~/components/ui/button';
import { ContractChangeDialog } from '~/features/contracts/components/ContractChangeDialog';
import { useContractDetail } from '~/features/contracts/hooks/useContracts';

import type { JSX } from 'react';
import type { ReceivableDetail } from '~/features/receivables/type';

export function ReceivableRestoreDialog({ detail }: { detail: ReceivableDetail }): JSX.Element {
  const [open, setOpen] = useState(false);
  const contract = useContractDetail(detail.customer.id);
  const pending = contract.data?.requests.some((request) => request.status === 'PENDING') ?? false;

  return (
    <>
      <Button
        type="button"
        size="sm"
        disabled={!contract.data || pending}
        onClick={() => {
          setOpen(true);
        }}
      >
        다시 수임
      </Button>
      {open && contract.data ? (
        <ContractChangeDialog
          contract={contract.data}
          mode="restore"
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
