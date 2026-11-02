/** Native stub: statement printing is browser-only. */
export function printStatementHtml(_html: string, _beforePrint?: () => void): Promise<void> {
  return Promise.reject(new Error('Printing statements is only available in the Director browser portal.'));
}
export function downloadStatementHtml(_html: string, _fileName: string): void {}
export const canPrintStatements = false;
