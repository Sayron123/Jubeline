const AGAIN =
  /^(?:(?:ok|okay|please|pls|puff|can you|now)[\s,]+)*(?:(?:try|do|run)(?:\s+(?:it|that|this))?\s+(?:again|once more|one more time)|retry|again)(?:[\s,]+(?:please|pls|puff|now))*[\s.!?]*$/i;

/**
 * The message to send. Puff gets each message alone, so "try again" stands for the last request.
 * @param last - the last request, if there was one
 */
export function wanted(message: string, last: string | null): string {
  return last !== null && AGAIN.test(message.trim()) ? last : message;
}
