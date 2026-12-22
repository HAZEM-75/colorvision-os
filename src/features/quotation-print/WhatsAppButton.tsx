/** Opens WhatsApp with a ready Arabic message. The user attaches the PDF and presses send. */
import { Button } from '../../components/Button';
import { whatsappMessage, whatsappUrl } from './whatsapp';

export function WhatsAppButton(p: {
  clientName: string;
  phone: string | null;
  number: string;
  total: bigint;
  validUntil: string | null;
}) {
  return (
    <Button
      variant="secondary"
      onClick={() =>
        window.open(
          whatsappUrl(p.phone, whatsappMessage(p)),
          '_blank',
          'noopener',
        )
      }
    >
      فتح واتساب برسالة جاهزة
    </Button>
  );
}
