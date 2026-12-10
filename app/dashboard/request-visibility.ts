export function showRequestForm(tool: { isOwner: boolean; available: boolean }) {
  return !tool.isOwner;
}
