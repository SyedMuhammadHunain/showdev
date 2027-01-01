import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Captures and exports are written relative to the working directory; keep them out of the project.
const directory = mkdtempSync(path.join(tmpdir(), 'demo-cr-test-'));
process.chdir(directory);
process.on('exit', () => {
  // Windows does not remove the folder a process is working in.
  process.chdir(tmpdir());
  rmSync(directory, { recursive: true, force: true });
});
