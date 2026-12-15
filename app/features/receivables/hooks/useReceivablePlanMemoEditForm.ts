import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { requestReceivablePlanMemoUpdate } from '~/features/receivables/api/receivableApi';
import { receivableQueryKeys } from '~/features/receivables/api/receivableQuery';
import { MAX_PLAN_MEMO_CONTENT_LENGTH } from '~/features/receivables/type';

import type { ChangeEvent } from 'react';
import type {
  ReceivablePlanMemo,
  ReceivablePlanMemoFieldErrors,
  ReceivablePlanMemoSubmission,
} from '~/features/receivables/type';

type ReceivablePlanMemoEditForm = {
  content: string;
  fieldErrors?: ReceivablePlanMemoFieldErrors;
  formError?: string;
  isSubmitting: boolean;
  canSave: boolean;
  closeDialog: () => void;
  changeContent: (event: ChangeEvent<HTMLTextAreaElement>) => void;
  submitMemo: () => void;
};

const transportErrorMessage = '분납계획 메모를 수정하지 못했습니다. 다시 시도하세요.';

export function useReceivablePlanMemoEditForm(
  customerId: string,
  memo: ReceivablePlanMemo,
  onClose: () => void,
): ReceivablePlanMemoEditForm {
  const queryClient = useQueryClient();
  const submitLock = useRef(false);
  const [content, setContent] = useState(memo.content);
  const mutation = useMutation({
    mutationFn: (submission: ReceivablePlanMemoSubmission) =>
      requestReceivablePlanMemoUpdate(customerId, memo.id, submission),
    onSuccess: (response) => {
      if (response.id === undefined || response.fieldErrors || response.formError) {
        return;
      }
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.planMemos(customerId) });
      toast('분납계획 메모를 수정했습니다.');
      onClose();
    },
    onSettled: () => {
      submitLock.current = false;
    },
  });
  const response = mutation.isError ? undefined : mutation.data;
  const isUnchanged = content.trim() === memo.content;

  function closeDialog(): void {
    if (submitLock.current || mutation.isPending) {
      return;
    }
    onClose();
  }

  function changeContent(event: ChangeEvent<HTMLTextAreaElement>): void {
    setContent(event.target.value.slice(0, MAX_PLAN_MEMO_CONTENT_LENGTH));
  }

  function submitMemo(): void {
    if (submitLock.current || mutation.isPending || isUnchanged) {
      return;
    }
    submitLock.current = true;
    mutation.mutate({ content: content.trim() });
  }

  return {
    content,
    fieldErrors: response?.fieldErrors,
    formError: mutation.isError ? transportErrorMessage : response?.formError,
    isSubmitting: mutation.isPending,
    canSave: !isUnchanged && !mutation.isPending,
    closeDialog,
    changeContent,
    submitMemo,
  };
}
