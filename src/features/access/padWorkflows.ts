import type { PadWorkflow } from './types';

export const preparationModules = [
  'newstyle',
  'lots',
  'process',
  'tags',
  'storage',
  'trolleys',
];
export function matchesPadWorkflow(workflow: PadWorkflow, modules: string[]) {
  return workflow === 'PROCESS_EXECUTION'
    ? modules.length === 0
    : modules.length === preparationModules.length &&
        preparationModules.every((key) => modules.includes(key));
}
