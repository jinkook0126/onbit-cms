import { Label } from '~/components/ui/label';
import { RadioGroup, RadioGroupItem } from '~/components/ui/radio-group';
import { useCatalogList } from '~/features/catalog/hooks/useCatalogList';
import { fieldLabel } from '~/lib/styles';

import type { JSX } from 'react';

type CustomerCaseTypeFilterProps = {
  caseTypeId: string | null;
  onCaseTypeChange: (caseTypeId: string | null) => void;
};

const allCaseTypes = 'all';

export function CustomerCaseTypeFilter({
  caseTypeId,
  onCaseTypeChange,
}: CustomerCaseTypeFilterProps): JSX.Element {
  const caseTypes = useCatalogList('case-types');
  const items = caseTypes.data?.items ?? [];

  function handleChange(value: string): void {
    if (value === allCaseTypes) {
      onCaseTypeChange(null);
      return;
    }
    if (items.some((item) => item.id === value)) {
      onCaseTypeChange(value);
    }
  }

  return (
    <div className="grid gap-3">
      <p id="customer-case-type-label" className={fieldLabel}>
        사건유형
      </p>
      <RadioGroup
        aria-labelledby="customer-case-type-label"
        value={caseTypeId ?? allCaseTypes}
        className="flex flex-wrap gap-x-4 gap-y-2"
        onValueChange={handleChange}
      >
        <Label htmlFor="customer-case-type-all" className="gap-3 font-normal text-foreground">
          <RadioGroupItem id="customer-case-type-all" value={allCaseTypes} />
          전체
        </Label>
        {items.map((item) => (
          <Label
            key={item.id}
            htmlFor={`customer-case-type-${item.id}`}
            className="gap-3 font-normal text-foreground"
          >
            <RadioGroupItem id={`customer-case-type-${item.id}`} value={item.id} />
            {item.name}
          </Label>
        ))}
      </RadioGroup>
    </div>
  );
}
