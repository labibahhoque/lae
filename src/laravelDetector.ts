import * as vscode from "vscode";

export async function isLaravelWorkspace(): Promise<boolean> {
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders || workspaceFolders.length === 0) return false;
  const root = workspaceFolders[0];

  // Check for common Laravel files
  const checks = [
    new vscode.RelativePattern(root, "artisan"),
    new vscode.RelativePattern(root, "routes/web.php"),
    new vscode.RelativePattern(root, "app/Http/Controllers/**"),
    new vscode.RelativePattern(root, "app/Models/**"),
    new vscode.RelativePattern(root, "composer.json"),
  ];

  // Quick existence checks: find any matching file
  for (const pattern of checks) {
    const files = await vscode.workspace.findFiles(pattern, undefined, 1);
    if (files && files.length > 0) return true;
  }

  // As a fallback, check composer.json contents for laravel/framework
  try {
    const composerUris = await vscode.workspace.findFiles(
      new vscode.RelativePattern(root, "composer.json"),
      undefined,
      1
    );
    if (composerUris.length) {
      const buf = await vscode.workspace.fs.readFile(composerUris[0]);
      const text = Buffer.from(buf).toString("utf8");
      if (
        text.includes("laravel/framework") ||
        text.includes("laravel/laravel")
      )
        return true;
    }
  } catch (e) {
    // ignore
  }

  return false;
}
