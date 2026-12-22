# B2c notes: print page, WhatsApp, division rules
- Print route `/quotations/:id/print?version=<no>`: default latest sent version, else latest. Draft prints a "مسودة" watermark.
- Company data lives only in `src/features/quotation-print/company.ts` (all empty). Empty prints a red dashed `[label]` box.
- Print reads only client_notes; never internal_notes, cost, margin, warnings.
- WhatsApp: pure helpers in `whatsapp.ts`; phone -> `20...` digits (Egypt default, `+`/`00` other countries kept); no phone -> `wa.me/?text=`; user attaches PDF and sends.
- Division rules page sends money as piaster strings and margin as a decimal string; empty = null = no rule.
- Known: Shell nav highlights both "الإعدادات" and "قواعد الأقسام" (prefix match; Shell is not mine).
