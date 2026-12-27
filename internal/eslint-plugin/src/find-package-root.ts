import { existsSync } from 'fs';
import { dirname, join } from 'path';

/** Finds the closest directory that has a `package.json` */
export function findPackageRoot(filename: string) {
  let directory = dirname(filename);
  while (!existsSync(join(directory, 'package.json'))) {
    const parent = dirname(directory);
    if (parent === directory) return dirname(filename);
    directory = parent;
  }
  return directory;
}
