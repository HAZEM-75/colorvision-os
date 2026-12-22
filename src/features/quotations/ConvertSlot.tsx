import { ConvertButton } from '../projects/ConvertButton';

/** Shown by QuotationPage only when the quotation is `accepted`. */
export function ConvertSlot({ quotationId }: { quotationId: string }) {
  return <ConvertButton quotationId={quotationId} />;
}
