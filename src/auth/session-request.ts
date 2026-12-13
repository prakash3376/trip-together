export async function runSessionRequest<T>(
  isCurrent: () => boolean,
  send: () => Promise<T>,
  handleError: (error: unknown) => Promise<void>,
): Promise<T> {
  function checkSession() {
    if (!isCurrent()) throw new Error('Please sign in to continue.');
  }

  checkSession();
  let result: T;
  try {
    result = await send();
  } catch (error) {
    checkSession();
    await handleError(error);
    throw error;
  }
  checkSession();
  return result;
}
