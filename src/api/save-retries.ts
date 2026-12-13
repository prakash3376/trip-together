export function createSaveRetries(nextId: () => string) {
  const attempts = new Map<string, string>();

  return {
    async send<T>(path: string, body: object, post: (body: object) => Promise<T>): Promise<T> {
      const signature = JSON.stringify([path, body]);
      let requestId = attempts.get(signature);
      if (!requestId) {
        requestId = nextId();
        attempts.set(signature, requestId);
      }
      const response = await post({ ...body, requestId });
      attempts.delete(signature);
      return response;
    },
  };
}
