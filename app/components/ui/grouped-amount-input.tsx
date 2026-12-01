import { useLayoutEffect, useRef } from 'react';

import { Input } from '~/components/ui/input';
import { formatGroupedAmount } from '~/lib/money';

import type { ChangeEvent, ComponentProps, JSX } from 'react';

type GroupedAmountInputProps = Omit<
  ComponentProps<'input'>,
  'value' | 'onChange' | 'inputMode'
> & {
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
};

function caretAfterDigits(masked: string, digitCount: number): number {
  if (digitCount <= 0) {
    return 0;
  }
  let seen = 0;
  for (let index = 0; index < masked.length; index += 1) {
    const character = masked[index] ?? '';
    if (character >= '0' && character <= '9') {
      seen += 1;
      if (seen === digitCount) {
        return index + 1;
      }
    }
  }
  return masked.length;
}

export function GroupedAmountInput({
  value,
  onChange,
  ...props
}: GroupedAmountInputProps): JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null);
  const caretDigits = useRef<number | null>(null);
  const masked = formatGroupedAmount(value);

  useLayoutEffect(() => {
    const input = inputRef.current;
    const digitCount = caretDigits.current;
    if (input === null || digitCount === null || document.activeElement !== input) {
      return;
    }
    const position = caretAfterDigits(masked, digitCount);
    input.setSelectionRange(position, position);
    caretDigits.current = null;
  }, [masked]);

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    const input = event.currentTarget;
    const caret = input.selectionStart ?? input.value.length;
    caretDigits.current = input.value.slice(0, caret).replace(/\D/g, '').length;
    onChange(event);
  }

  return (
    <Input ref={inputRef} inputMode="numeric" value={masked} onChange={handleChange} {...props} />
  );
}
