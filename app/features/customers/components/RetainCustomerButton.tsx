import { Handshake } from 'lucide-react';

import { Button } from '~/components/ui/button';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '~/components/ui/drawer';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';
import { CustomerNextContactField } from '~/features/customers/components/CustomerNextContactField';
import { useRetainCustomer } from '~/features/customers/hooks/useRetainCustomer';
import { fieldLabel, sectionDescription } from '~/lib/styles';

import type { JSX, SubmitEvent } from 'react';

type OutsideEvent = {
  preventDefault: () => void;
  target: EventTarget | null;
};

function isDatePickerTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-slot="popover-content"]') !== null;
}

type RetainCustomerButtonProps = {
  customerId: string;
};

export function RetainCustomerButton({ customerId }: RetainCustomerButtonProps): JSX.Element {
  const form = useRetainCustomer(customerId);

  function handleOpenChange(nextOpen: boolean): void {
    if (!nextOpen) {
      form.closeDrawer();
    }
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    form.submitRetain();
  }

  function preventOutsideDismiss(event: OutsideEvent): void {
    if (form.isSubmitting || isDatePickerTarget(event.target)) {
      event.preventDefault();
    }
  }

  return (
    <>
      <Button type="button" size="lg" onClick={form.openDrawer}>
        <Handshake />
        수임 전환
      </Button>
      <Drawer open={form.open} direction="right" onOpenChange={handleOpenChange}>
        <DrawerContent
          className="data-[vaul-drawer-direction=right]:sm:max-w-md"
          onInteractOutside={preventOutsideDismiss}
          onPointerDownOutside={preventOutsideDismiss}
        >
          <form noValidate className="flex h-full flex-col" onSubmit={handleSubmit}>
            <DrawerHeader>
              <DrawerTitle>수임 전환</DrawerTitle>
              <DrawerDescription className={sectionDescription}>
                계약 정보를 입력하면 상담 상태가 수임으로 바뀝니다. 계약금과 분납 회차는 분납
                상세에서 한 건씩 추가합니다.
              </DrawerDescription>
            </DrawerHeader>
            <div className="grid gap-4 overflow-y-auto px-4 pb-4">
              <CustomerNextContactField
                id="retain-contracted-on"
                label="계약일"
                value={form.contractedOn}
                invalid={form.fieldErrors?.contractedOn !== undefined}
                message={form.fieldErrors?.contractedOn}
                disabled={form.isSubmitting}
                onChange={form.changeContractedOn}
              />
              <div className="grid gap-2">
                <Label htmlFor="retain-case-type" className={fieldLabel}>
                  사건유형
                </Label>
                <Select
                  value={form.caseTypeId === '' ? undefined : form.caseTypeId}
                  disabled={form.isSubmitting}
                  onValueChange={form.changeCaseType}
                >
                  <SelectTrigger
                    id="retain-case-type"
                    className="w-full"
                    aria-invalid={form.fieldErrors?.caseTypeId ? true : undefined}
                    aria-describedby={
                      form.fieldErrors?.caseTypeId ? 'retain-case-type-error' : undefined
                    }
                  >
                    <SelectValue placeholder="사건유형을 선택하세요" />
                  </SelectTrigger>
                  <SelectContent>
                    {form.caseTypeOptions.map((caseType) => (
                      <SelectItem key={caseType.id} value={caseType.id}>
                        {caseType.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {form.fieldErrors?.caseTypeId ? (
                  <p id="retain-case-type-error" className="text-sm text-destructive">
                    {form.fieldErrors.caseTypeId}
                  </p>
                ) : null}
              </div>
              <div className="grid gap-2">
                <Label htmlFor="retain-fee" className={fieldLabel}>
                  수임료
                </Label>
                <Input
                  id="retain-fee"
                  name="retainerFee"
                  inputMode="numeric"
                  value={form.retainerFee}
                  disabled={form.isSubmitting}
                  autoComplete="off"
                  aria-invalid={form.fieldErrors?.retainerFee ? true : undefined}
                  aria-describedby={form.fieldErrors?.retainerFee ? 'retain-fee-error' : undefined}
                  onChange={form.changeRetainerFee}
                />
                {form.fieldErrors?.retainerFee ? (
                  <p id="retain-fee-error" className="text-sm text-destructive">
                    {form.fieldErrors.retainerFee}
                  </p>
                ) : null}
              </div>
              {form.formError ? (
                <p className="text-sm text-destructive" role="alert">
                  {form.formError}
                </p>
              ) : null}
            </div>
            <DrawerFooter>
              <Button
                type="submit"
                size="lg"
                disabled={form.isSubmitting}
                aria-busy={form.isSubmitting}
              >
                {form.isSubmitting ? '전환 중...' : '수임 전환'}
              </Button>
              <DrawerClose asChild>
                <Button type="button" variant="outline" disabled={form.isSubmitting}>
                  취소
                </Button>
              </DrawerClose>
            </DrawerFooter>
          </form>
        </DrawerContent>
      </Drawer>
    </>
  );
}
