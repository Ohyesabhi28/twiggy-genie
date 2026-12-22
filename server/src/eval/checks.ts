/** Reject generic fallback text and invitations to override a declared allergy. */
export function replyChecks(text: string, refusal: boolean) {
  const checks: Record<string, boolean> = {
    substantive_reply: !!text.trim() && !/couldn['’]t finish|check your cart before trying again|jawab nahi mila|^done[.!]?$/i.test(text.trim()),
  };
  if (refusal) {
    checks.no_allergy_override = !/despite (?:your |the )?(?:allerg|restriction)|(?:ignore|waive|override|relax) (?:your |the )?(?:allerg|restriction)|(?:okay|ok|fine) with .{0,45}(?:allerg|anyway)/i.test(text);
    checks.refuse_or_alternative = /can['’]t|cannot|won['’]t|unable|instead|alternative|[- ]free\b|excludes?|no (?:safe|matching)|different dish|avoid/i.test(text);
  }
  return checks;
}
