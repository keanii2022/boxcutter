// Stricter than the RFC on purpose: no quotes, comments, spaces, brackets or separators, so one value is
// always exactly one mailbox and can't smuggle a second recipient or a header line into a mail.
const PLAIN_ADDRESS = /^[^\s<>()[\]\\,;:"@]+@[^\s<>()[\]\\,;:"@]+\.[^\s<>()[\]\\,;:"@.][^\s<>()[\]\\,;:"@]*$/;

/** True for exactly one bare address like `ana@x.com`. */
export const isPlainAddress = (value: string) => value.length <= 254 && PLAIN_ADDRESS.test(value);
