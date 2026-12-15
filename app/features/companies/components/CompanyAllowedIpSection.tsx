import { useState } from 'react';

import { Button } from '~/components/ui/button';
import { CompanyAllowedIpDeleteDialog } from '~/features/companies/components/CompanyAllowedIpDeleteDialog';
import { CompanyAllowedIpFormDialog } from '~/features/companies/components/CompanyAllowedIpFormDialog';
import { fieldValue, sectionDescription } from '~/lib/styles';

import type { JSX } from 'react';
import type { CompanyAllowedIp, CompanyDetail } from '~/features/companies/type';

type CompanyAllowedIpSectionProps = {
  company: CompanyDetail;
};

export function CompanyAllowedIpSection({ company }: CompanyAllowedIpSectionProps): JSX.Element {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CompanyAllowedIp | null>(null);
  const [deleting, setDeleting] = useState<CompanyAllowedIp | null>(null);

  return (
    <section
      className="grid gap-4 border-t border-border pt-8"
      aria-labelledby="company-ip-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-1">
          <h2 id="company-ip-heading" className="text-base font-semibold text-foreground">
            접근 IP
          </h2>
          <p className={sectionDescription}>
            회사 마스터와 직원은 여기에 등록된 IPv4에서만 로그인할 수 있습니다.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setCreating(true);
          }}
        >
          등록
        </Button>
      </div>
      {company.allowedIps.length === 0 ? (
        <div className="grid gap-3">
          <p role="status" className="text-sm text-destructive">
            등록된 IP가 없으면 이 회사 계정은 로그인할 수 없습니다.
          </p>
          <div className="flex min-h-24 items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-8 text-center">
            <p className="text-sm text-muted-foreground">등록된 접근 IP가 없습니다.</p>
          </div>
        </div>
      ) : (
        <ul className="grid gap-2">
          {company.allowedIps.map((allowedIp) => (
            <li
              key={allowedIp.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-4 py-3"
            >
              <p className={`${fieldValue} font-mono`}>{allowedIp.address}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`${allowedIp.address} 수정`}
                  onClick={() => {
                    setEditing(allowedIp);
                  }}
                >
                  수정
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`${allowedIp.address} 삭제`}
                  onClick={() => {
                    setDeleting(allowedIp);
                  }}
                >
                  삭제
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {creating ? (
        <CompanyAllowedIpFormDialog
          companyId={company.id}
          allowedIp={null}
          onClose={() => {
            setCreating(false);
          }}
        />
      ) : null}
      {editing ? (
        <CompanyAllowedIpFormDialog
          companyId={company.id}
          allowedIp={editing}
          onClose={() => {
            setEditing(null);
          }}
        />
      ) : null}
      <CompanyAllowedIpDeleteDialog
        companyId={company.id}
        allowedIp={deleting}
        onClose={() => {
          setDeleting(null);
        }}
      />
    </section>
  );
}
