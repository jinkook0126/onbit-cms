import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { requestCustomerExport } from '~/features/customers/api/customerApi';

import type { CustomerListParams } from '~/features/customers/type';

type CustomerListExport = {
  isExporting: boolean;
  exportCustomers: () => void;
};

const exportErrorMessage = '상담 고객 목록을 내려받지 못했습니다. 다시 시도하세요.';

export function useCustomerListExport(params: CustomerListParams): CustomerListExport {
  const exportLock = useRef(false);
  const [isExporting, setIsExporting] = useState(false);

  function exportCustomers(): void {
    if (exportLock.current) {
      return;
    }
    exportLock.current = true;
    setIsExporting(true);
    void requestCustomerExport(params)
      .catch(() => {
        toast(exportErrorMessage);
      })
      .finally(() => {
        exportLock.current = false;
        setIsExporting(false);
      });
  }

  return { isExporting, exportCustomers };
}
