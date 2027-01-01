/** React Activity preserves a hidden experiment's DOM and state, but its
 * drawing effects are disconnected. The next visible mount resizes and
 * redraws the canvases from the retained model. Keep the model, not its
 * last full-resolution bitmap (which can be several MiB per instrument). */
export function releaseHiddenLabCanvases(root: ParentNode): void {
  for (const canvas of root.querySelectorAll<HTMLCanvasElement>('[data-lab][data-active="false"][hidden] canvas')) {
    if (canvas.width !== 0) canvas.width = 0;
    if (canvas.height !== 0) canvas.height = 0;
  }
}
