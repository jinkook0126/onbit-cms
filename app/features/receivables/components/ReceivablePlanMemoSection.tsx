import { useState } from 'react';

import { Button } from '~/components/ui/button';
import { Skeleton } from '~/components/ui/skeleton';
import { ReceivablePlanMemoCreateDialog } from '~/features/receivables/components/ReceivablePlanMemoCreateDialog';
import { ReceivablePlanMemoDeleteDialog } from '~/features/receivables/components/ReceivablePlanMemoDeleteDialog';
import { ReceivablePlanMemoEditDialog } from '~/features/receivables/components/ReceivablePlanMemoEditDialog';
import { useReceivablePlanMemos } from '~/features/receivables/hooks/useReceivablePlanMemos';
import { readQueryError } from '~/lib/formError';
import { fieldLabel, fieldValue, pageSurface } from '~/lib/styles';

import type { JSX } from 'react';
import type { ReceivablePlanMemo } from '~/features/receivables/type';

type ReceivablePlanMemoSectionProps = {
  customerId: string;
};

function formatMemoCreatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  const [year, month, day] = formatted.split('-');
  if (!year || !month || !day) {
    return formatted;
  }
  return `${year}. ${month}. ${day}.`;
}

function MemoCard({
  memo,
  onEdit,
  onDelete,
}: {
  memo: ReceivablePlanMemo;
  onEdit: (memo: ReceivablePlanMemo) => void;
  onDelete: (memo: ReceivablePlanMemo) => void;
}): JSX.Element {
  const createdOn = formatMemoCreatedAt(memo.createdAt);

  return (
    <article className={`${pageSurface} grid gap-3 p-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="flex items-center gap-2">
          <span className={fieldLabel}>작성일</span>
          <time className={fieldValue} dateTime={memo.createdAt}>
            {createdOn}
          </time>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`${createdOn} 분납계획 메모 수정`}
            onClick={() => {
              onEdit(memo);
            }}
          >
            수정
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`${createdOn} 분납계획 메모 삭제`}
            onClick={() => {
              onDelete(memo);
            }}
          >
            삭제
          </Button>
        </div>
      </div>
      <div className="grid gap-2">
        <p className={fieldLabel}>내용</p>
        <p className="text-sm whitespace-pre-wrap text-foreground">{memo.content}</p>
      </div>
    </article>
  );
}

export function ReceivablePlanMemoSection({
  customerId,
}: ReceivablePlanMemoSectionProps): JSX.Element {
  const memos = useReceivablePlanMemos(customerId);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ReceivablePlanMemo | null>(null);
  const [deleting, setDeleting] = useState<ReceivablePlanMemo | null>(null);

  let body: JSX.Element;
  if (memos.isPending) {
    body = (
      <div className={`${pageSurface} p-4`} aria-hidden="true">
        <Skeleton className="h-24 w-full" />
      </div>
    );
  } else if (memos.isError) {
    body = (
      <p role="alert" className="text-sm text-destructive">
        {readQueryError(memos.error, '분납계획 메모를 불러오지 못했습니다.')}
      </p>
    );
  } else if (memos.data.memos.length === 0) {
    body = (
      <div className="flex min-h-24 items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-8 text-center">
        <p className="text-sm text-muted-foreground">등록된 분납계획 메모가 없습니다.</p>
      </div>
    );
  } else {
    body = (
      <div className="grid gap-3">
        {memos.data.memos.map((memo) => (
          <MemoCard key={memo.id} memo={memo} onEdit={setEditing} onDelete={setDeleting} />
        ))}
      </div>
    );
  }

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-foreground">분납계획 메모</h2>
        <Button
          type="button"
          onClick={() => {
            setCreating(true);
          }}
        >
          메모 입력
        </Button>
      </div>
      {body}
      {creating ? (
        <ReceivablePlanMemoCreateDialog
          customerId={customerId}
          onClose={() => {
            setCreating(false);
          }}
        />
      ) : null}
      {editing ? (
        <ReceivablePlanMemoEditDialog
          key={editing.id}
          customerId={customerId}
          memo={editing}
          onClose={() => {
            setEditing(null);
          }}
        />
      ) : null}
      <ReceivablePlanMemoDeleteDialog
        customerId={customerId}
        memo={deleting}
        onClose={() => {
          setDeleting(null);
        }}
      />
    </section>
  );
}
