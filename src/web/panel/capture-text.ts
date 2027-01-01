export function captureText(isAddingPage: boolean, position: string): string {
  if (isAddingPage) return 'Capturing the page.';
  return position;
}
