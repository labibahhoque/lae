import * as vscode from "vscode";
import { ProviderManager } from "../providerManager";
import { isLaravelWorkspace } from "../laravelDetector";

export function registerGenerateViewCommand(
  context: vscode.ExtensionContext,
  pm: ProviderManager
) {
  const disposable = vscode.commands.registerCommand(
    "lae.generateView",
    async () => {
      if (!(await isLaravelWorkspace())) {
        vscode.window.showErrorMessage(
          "Not a Laravel workspace. Open a Laravel project to use this command."
        );
        return;
      }

      const viewName = await vscode.window.showInputBox({
        prompt: "View name (e.g. users.index, welcome, or admin/dashboard)",
        placeHolder: "folder.view or just view"
      });
      if (!viewName) {
        return;
      }

      const viewType = await vscode.window.showQuickPick(
        [
          { label: "Blade Template", description: ".blade.php file with Laravel syntax", value: "blade" },
          { label: "HTML Template", description: ".html file with basic HTML/CSS", value: "html" },
          { label: "Both", description: "Generate both Blade and HTML versions", value: "both" }
        ],
        {
          placeHolder: "Choose template type"
        }
      );
      if (!viewType) {
        return;
      }

      const purpose =
        (await vscode.window.showInputBox({
          prompt: "Describe what this view should display (e.g. 'user list with search and pagination')",
        })) || "";

      const providers = pm.getConfiguredProviders();
      if (providers.length === 0) {
        vscode.window.showErrorMessage("No AI providers with valid API keys configured. Please set API keys in VS Code settings.");
        return;
      }

      // Generate view from all providers
      const viewOptions: Array<{provider: string, bladeCode?: string, htmlCode?: string}> = [];
      const failedProviders: Array<{provider: string, error: string}> = [];

      for (const provider of providers) {
        try {
          console.log(`Generating view with provider: ${provider.name}`);

          let bladeResult: string | undefined;
          let htmlResult: string | undefined;

          if (viewType.value === "blade" || viewType.value === "both") {
            const bladePrompt = `Generate a Laravel Blade template named "${viewName}". Purpose: ${purpose}.

Requirements:
- Use proper Blade syntax (@extends, @section, @yield, etc.)
- Include basic HTML structure with semantic elements
- Add appropriate CSS classes for styling
- Include common Laravel view patterns (CSRF tokens, error handling, etc.)
- Make it responsive and accessible
- Use Bootstrap or Tailwind-like utility classes for styling
- Include placeholder content that matches the described purpose

Provide ONLY the complete Blade template content, no explanations.`;

            bladeResult = await provider.complete(bladePrompt, {
              model: "gpt-4o-mini",
            });
          }

          if (viewType.value === "html" || viewType.value === "both") {
            const htmlPrompt = `Generate an HTML template named "${viewName}". Purpose: ${purpose}.

Requirements:
- Use semantic HTML5 structure
- Include basic CSS styling (internal stylesheet)
- Make it responsive with media queries
- Include appropriate meta tags and accessibility attributes
- Add placeholder content that matches the described purpose
- Use modern CSS with flexbox/grid where appropriate
- Include basic JavaScript if needed for interactivity

Provide ONLY the complete HTML document, no explanations.`;

            htmlResult = await provider.complete(htmlPrompt, {
              model: "gpt-4o-mini",
            });
          }

          console.log(`Provider ${provider.name} succeeded`);
          viewOptions.push({
            provider: provider.name,
            bladeCode: bladeResult,
            htmlCode: htmlResult
          });
        } catch (err: any) {
          const errorMsg = `Provider ${provider.name} failed: ${err.message}`;
          console.error(errorMsg);
          failedProviders.push({
            provider: provider.name,
            error: err.message
          });
        }
      }

      // Log summary
      console.log(`View generation summary: ${viewOptions.length} succeeded, ${failedProviders.length} failed`);
      if (failedProviders.length > 0) {
        console.log('Failed providers:', failedProviders);
      }

      if (viewOptions.length === 0) {
        const errorDetails = failedProviders.map(fp => `${fp.provider}: ${fp.error}`).join('\n');
        vscode.window.showErrorMessage(`All AI providers failed to generate view. Details:\n${errorDetails}`);
        return;
      }

      // Let user choose which view to use
      const picks = viewOptions.map((option, index) => ({
        label: option.provider,
        description: viewType.value === "both"
          ? "Generated both Blade and HTML versions"
          : `Generated ${viewType.label}`,
        detail: `View: ${viewName}`,
        index: index
      }));

      const selected = await vscode.window.showQuickPick(picks, {
        placeHolder: 'Choose which AI-generated view to create'
      });

      if (!selected) {
        return;
      }

      const chosenOption = viewOptions[selected.index];
      const ws = vscode.workspace.workspaceFolders![0].uri;
      const viewsFolderUri = vscode.Uri.joinPath(ws, "resources", "views");

      // Ensure views directory exists
      await vscode.workspace.fs.createDirectory(viewsFolderUri);

      const createdFiles: string[] = [];

      // Handle view name with dots (subdirectories)
      const viewParts = viewName.split('.');
      const fileName = viewParts.pop()!; // Last part is filename
      const subDir = viewParts.join('/'); // Remaining parts are subdirectories

      if (chosenOption.bladeCode) {
        // Create subdirectory if needed
        let bladeDirUri = viewsFolderUri;
        if (subDir) {
          bladeDirUri = vscode.Uri.joinPath(viewsFolderUri, subDir);
          await vscode.workspace.fs.createDirectory(bladeDirUri);
        }

        const bladeFileUri = vscode.Uri.joinPath(bladeDirUri, `${fileName}.blade.php`);
        await vscode.workspace.fs.writeFile(
          bladeFileUri,
          Buffer.from(chosenOption.bladeCode, "utf8")
        );
        createdFiles.push(`${viewName}.blade.php`);
      }

      if (chosenOption.htmlCode) {
        // Create subdirectory if needed
        let htmlDirUri = viewsFolderUri;
        if (subDir) {
          htmlDirUri = vscode.Uri.joinPath(viewsFolderUri, subDir);
          await vscode.workspace.fs.createDirectory(htmlDirUri);
        }

        const htmlFileUri = vscode.Uri.joinPath(htmlDirUri, `${fileName}.html`);
        await vscode.workspace.fs.writeFile(
          htmlFileUri,
          Buffer.from(chosenOption.htmlCode, "utf8")
        );
        createdFiles.push(`${viewName}.html`);
      }

      vscode.window.showInformationMessage(
        `Created ${createdFiles.join(' and ')} in resources/views (from ${chosenOption.provider})`
      );

      // Open the first created file
      let fileToOpen: vscode.Uri;
      if (chosenOption.bladeCode) {
        const bladeDirUri = subDir ? vscode.Uri.joinPath(viewsFolderUri, subDir) : viewsFolderUri;
        fileToOpen = vscode.Uri.joinPath(bladeDirUri, `${fileName}.blade.php`);
      } else {
        const htmlDirUri = subDir ? vscode.Uri.joinPath(viewsFolderUri, subDir) : viewsFolderUri;
        fileToOpen = vscode.Uri.joinPath(htmlDirUri, `${fileName}.html`);
      }

      const doc = await vscode.workspace.openTextDocument(fileToOpen);
      await vscode.window.showTextDocument(doc);
    }
  );

  context.subscriptions.push(disposable);
}