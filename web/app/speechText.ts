export function spokenText(text: string) {
  // Keep the visual receipt intact. Only narrate the known preview format.
  const preview = /^([^:\n]+): (\d+ × .+?)\. ₹([\d,]+) · (\d+) min · (.+?)\. Shall I place it\?([\s\S]*)$/.exec(text);
  if (preview) {
    const [, restaurant, items, total, minutes, address, warnings] = preview;
    const dishes = items.replace(/, (?=\d+ × )/g, " and ")
      .replace(/(\d+) × ([^,]+?) \(Regular\)/gi, "$1 regular $2")
      .replace(/(\d+) × /g, "$1 ").replace(/ +/g, " ").trim();
    text = `You've got ${dishes} from ${restaurant}. That's ₹${total}, with delivery to ${address} in about ${minutes} minutes.${warnings} Shall I place it?`;
  }
  return text.replace(/\*\*|⚠️?/g, "")
    .replace(/₹\d+ exceeds (₹\d+) budget\./g, "That's over your budget of $1.")
    .replace(/₹\s*(\d+(?:,\d+)*)/g, (_, amount: string) => amount.replaceAll(",", "") + " rupees")
    .replace(/\bETA\s+(\d+)\s*min\b/gi, "Delivery in $1 minutes")
    .replace(/(\d+)\s*×\s*/g, "$1 ")
    .replace(/\s*·\s*/g, ". ")
    .replace(/\s*\(Regular\)/gi, ", regular size")
    .replace(/\b(ord_[\w-]+)\b/g, "").trim();
}

export function speechParts(text: string) {
  return text.split(/(?<=\.) (?=That's \d+ rupees, with delivery)/);
}
