export async function signOutLocally(forget: () => Promise<void>, revoke?: () => Promise<unknown>) {
  await forget();
  // Once the device is signed out, try revocation without making the UI depend on the network.
  if (revoke) void Promise.resolve().then(revoke).catch(() => undefined);
}
