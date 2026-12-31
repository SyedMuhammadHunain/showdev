/** What the running capture is doing, for the UI to poll. */
let message = '';

export const captureProgress = {
  get: () => message,
  set: (next: string) => {
    message = next;
  },
};
