import * as vscode from "vscode";
import { ProviderManager } from "../providerManager";
import { isLaravelWorkspace } from "../laravelDetector";

export function registerGenerateTestsCommand(
  context: vscode.ExtensionContext,
  pm: ProviderManager
) {
  const disposable = vscode.commands.registerCommand(
    "lae.generateTests",
    async () => {
      if (!(await isLaravelWorkspace())) {
        vscode.window.showErrorMessage(
          "Not a Laravel workspace. Open a Laravel project to use this command."
        );
        return;
      }

      // Find PHP classes in the app directory
      const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
      if (!workspaceFolder) {
        vscode.window.showErrorMessage("No workspace folder found.");
        return;
      }

      const phpFiles = await vscode.workspace.findFiles(
        "app/**/*.php",
        "app/**/vendor/**",
        100
      );

      if (phpFiles.length === 0) {
        vscode.window.showErrorMessage("No PHP files found in the app directory.");
        return;
      }

      // Extract class names from PHP files
      const classOptions: Array<{label: string, detail: string, fileUri: vscode.Uri}> = [];

      for (const fileUri of phpFiles) {
        try {
          const document = await vscode.workspace.openTextDocument(fileUri);
          const content = document.getText();

          // Simple regex to find class declarations
          const classMatch = content.match(/class\s+(\w+)/);
          if (classMatch) {
            const className = classMatch[1];
            const relativePath = vscode.workspace.asRelativePath(fileUri);
            classOptions.push({
              label: className,
              detail: relativePath,
              fileUri: fileUri
            });
          }
        } catch (err) {
          // Skip files that can't be read
          console.log(`Could not read ${fileUri.fsPath}:`, err);
        }
      }

      if (classOptions.length === 0) {
        vscode.window.showErrorMessage("No PHP classes found in the app directory.");
        return;
      }

      // Let user choose which class to generate tests for
      const selectedClass = await vscode.window.showQuickPick(classOptions, {
        placeHolder: "Choose a class to generate PHPUnit tests for"
      });

      if (!selectedClass) {
        return;
      }

      // Read the class file to understand its structure
      const classDocument = await vscode.workspace.openTextDocument(selectedClass.fileUri);
      const classContent = classDocument.getText();

      const allProviders = pm.getAllProviders();
      const providers = allProviders.filter(provider => (provider as any).apiKey);
      if (providers.length === 0) {
        vscode.window.showErrorMessage("No AI providers with valid API keys configured. Please set API keys in VS Code settings.");
        return;
      }

      const prompt = `Generate comprehensive PHPUnit tests for this Laravel class. Analyze the class structure and create meaningful test cases including:

1. Unit tests for all public methods
2. Edge cases and error conditions
3. Mocking for dependencies
4. Data providers where appropriate
5. Proper test naming conventions

Class file: ${selectedClass.detail}
Class content:
${classContent}

Generate a complete PHPUnit test file with proper namespace, use statements, and Laravel testing conventions. Include setUp() method if needed. Focus on testing the core functionality and business logic.`;

      // Generate test code from all providers
      const testOptions: Array<{provider: string, code: string}> = [];
      const failedProviders: Array<{provider: string, error: string}> = [];

      for (const provider of providers) {
        try {
          console.log(`Generating tests with provider: ${provider.name}`);
          const result = await provider.complete(prompt, {
            maxTokens: 2000, // Allow longer responses for test generation
          });
          console.log(`Provider ${provider.name} succeeded`);
          testOptions.push({
            provider: provider.name,
            code: result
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
      console.log(`Test generation summary: ${testOptions.length} succeeded, ${failedProviders.length} failed`);
      if (failedProviders.length > 0) {
        console.log('Failed providers:', failedProviders);
      }

      if (testOptions.length === 0) {
        const errorDetails = failedProviders.map(fp => `${fp.provider}: ${fp.error}`).join('\n');
        vscode.window.showErrorMessage(`All AI providers failed to generate tests. Details:\n${errorDetails}`);
        return;
      }

      // Let user choose which test code to use
      const picks = testOptions.map((option, index) => ({
        label: option.provider,
        description: option.code.substring(0, 100) + (option.code.length > 100 ? '...' : ''),
        detail: `Generated PHPUnit tests by ${option.provider}`,
        index: index
      }));

      const selected = await vscode.window.showQuickPick(picks, {
        placeHolder: 'Choose which AI-generated test suite to create'
      });

      if (!selected) {
        return;
      }

      const chosenOption = testOptions[selected.index];

      // Clean up the generated code (remove markdown formatting if present)
      let cleanCode = chosenOption.code.trim();
      cleanCode = cleanCode.replace(/^```[\w]*\n?/gm, '').replace(/```\s*$/gm, '');

      // Write file to tests/Feature or tests/Unit directory
      const ws = vscode.workspace.workspaceFolders![0].uri;
      const testDir = selectedClass.label.includes('Controller') ? 'Feature' : 'Unit';
      const folderUri = vscode.Uri.joinPath(ws, "tests", testDir);
      await vscode.workspace.fs.createDirectory(folderUri);

      const testFileName = `${selectedClass.label}Test.php`;
      const fileUri = vscode.Uri.joinPath(folderUri, testFileName);

      await vscode.workspace.fs.writeFile(
        fileUri,
        Buffer.from(cleanCode, "utf8")
      );

      vscode.window.showInformationMessage(
        `${testFileName} created in tests/${testDir} (from ${chosenOption.provider})`
      );

      // Open the new test file
      const doc = await vscode.workspace.openTextDocument(fileUri);
      await vscode.window.showTextDocument(doc);
    }
  );

  context.subscriptions.push(disposable);
}
