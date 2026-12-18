/**
 * True when a model's "transcription" is a refusal or a question back to us
 * rather than the document's text. Such output must never be stored as the
 * text of an official record.
 */
export function isModelRefusal(text: string): boolean {
  const head = text.slice(0, 400).toLowerCase().replace(/[\u2018\u2019]/g, "'");
  return /^(i'm sorry|i am sorry|sorry|i can't|i cannot|i'm unable|i am unable|unfortunately,? i)\b/.test(head.trimStart())
    || /\b(i can't|i cannot|i'm unable to) (transcribe|assist|help with|reveal|provide)\b/.test(head)
    || /which option would you like\??/.test(head);
}
