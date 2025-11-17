import * as vscode from "vscode";
import { ProviderManager } from "./providerManager";
import { isLaravelWorkspace } from "./laravelDetector";

export class LaravelSidebarProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = "laeSidebarView"; // Must match views.id in package.json
  private _view?: vscode.WebviewView;
  private chatHistory: Array<{sender: string, message: string, timestamp: string}> = [];
  private uploadedFiles: Array<{name: string, content: string}> = [];

  constructor(
    private readonly _context: vscode.ExtensionContext,
    private readonly pm: ProviderManager
  ) {}

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ) {
    this._view = webviewView;

    webviewView.webview.options = { 
      enableScripts: true 
    };
    
    webviewView.webview.html = this.getHtmlForWebview(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(async (msg) => {
      if (msg.command === "runCommand") {
        await this.handleCommand(msg.name);
      } else if (msg.command === "sendChatMessage") {
        await this.handleChatMessage(msg.message);
      } else if (msg.command === "uploadFiles") {
        await this.handleFileUpload(msg.files);
      } else if (msg.command === "copyMessage") {
        await this.handleCopyMessage(msg.message);
      }
    });
  }

  private getHtmlForWebview(webview: vscode.Webview): string {
    const buttons = [
      { name: "selectProvider", label: "Select AI" },
      { name: "askSelection", label: "Ask AI" },
      { name: "insertAICode", label: "Insert Code" },
      { name: "generateController", label: "Generate Controller" },
      { name: "generateModel", label: "Generate Model & Migration" },
      { name: "explainLaravelCode", label: "Explain Laravel Code" },
      {
        name: "convertToResourceController",
        label: "Convert to Resource Controller",
      },
      { name: "writeValidationRules", label: "Write Validation Rules" },
    ];

    const buttonsHtml = buttons
      .map(
        (b) => `<button onclick="runCommand('${b.name}')">${b.label}</button>`
      )
      .join("\n");

    const chatMessagesHtml = this.chatHistory.map((msg, index) => {
      const isCodeResponse = msg.message.includes('// Generated') && msg.message.includes('code - ready to copy');
      const messageClass = isCodeResponse ? 'code-response' : 
        (msg.sender === 'You' ? 'user' : msg.sender === 'System' ? 'system' : 'ai');
      
      let messageContent = msg.message;
      if (isCodeResponse) {
        // Extract just the code part (after the header comments)
        const lines = msg.message.split('\n');
        const codeStartIndex = lines.findIndex(line => !line.startsWith('//'));
        if (codeStartIndex !== -1) {
          const codeLines = lines.slice(codeStartIndex);
          messageContent = codeLines.join('\n');
        }
      }
      
      return `<div class="message ${messageClass}">
        <div class="message-header">
          <strong>${msg.sender}</strong> <small>${msg.timestamp}</small>
          <button class="copy-btn" onclick="copyMessage('${index}')">Copy</button>
        </div>
        <div class="message-content">${messageContent.replace(/\n/g, '<br>')}</div>
      </div>`;
    }).join('');

    const uploadedFilesHtml = this.uploadedFiles.length > 0 ? 
      `<div class="uploaded-files">
        <h5>Uploaded Files:</h5>
        <ul>${this.uploadedFiles.map(f => `<li>${f.name}</li>`).join('')}</ul>
      </div>` : '';

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          body { 
            font-family: var(--vscode-font-family);
            padding: 10px;
            color: var(--vscode-foreground);
            margin: 0;
          }
          button { 
            width: auto; 
            margin: 0; 
            padding: 4px 6px; 
            font-size: 12px;
            cursor: pointer;
            background-color: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
            border: none;
            border-radius: 2px;
          }
          button:hover {
            background-color: var(--vscode-button-hoverBackground);
          }
          .buttons-container {
            display: flex;
            flex-wrap: wrap;
            gap: 5px;
            margin-bottom: 10px;
          }
          .chat-container {
            margin-top: 20px;
            border-top: 1px solid var(--vscode-panel-border);
            padding-top: 10px;
          }
          .chat-messages {
            max-height: 400px;
            overflow-y: auto;
            margin-bottom: 10px;
          }
          .message {
            margin: 5px 0;
            padding: 8px;
            border-radius: 4px;
            position: relative;
          }
          .message.user {
            background-color: var(--vscode-textBlockQuote-background);
            border-left: 3px solid var(--vscode-textLink-foreground);
          }
          .message.ai {
            background-color: var(--vscode-input-background);
            border-left: 3px solid var(--vscode-charts-green);
          }
          .message.system {
            background-color: var(--vscode-inputValidation-infoBackground);
            border-left: 3px solid var(--vscode-inputValidation-infoBorder);
            font-style: italic;
          }
          .message.code-response {
            background-color: var(--vscode-textCodeBlock-background);
            border-left: 3px solid var(--vscode-charts-blue);
            font-family: var(--vscode-editor-font-family);
          }
          .message-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 4px;
          }
          .copy-btn {
            width: auto !important;
            padding: 2px 6px !important;
            font-size: 12px;
            background: transparent !important;
            color: var(--vscode-foreground) !important;
            border: 1px solid var(--vscode-panel-border) !important;
          }
          .copy-btn:hover {
            background: var(--vscode-toolbar-hoverBackground) !important;
          }
          .message-content {
            white-space: pre-wrap;
            word-wrap: break-word;
            font-size: 13px;
          }
          .message.code-response .message-content {
            font-family: 'Courier New', monospace !important;
            font-size: 13px !important;
            line-height: 1.4 !important;
            white-space: pre !important;
            background-color: var(--vscode-textCodeBlock-background) !important;
            padding: 12px !important;
            border-radius: 4px !important;
            overflow-x: auto !important;
            margin: 8px 0 !important;
            border: 1px solid var(--vscode-textCodeBlock-border, var(--vscode-panel-border)) !important;
          }
          .chat-input {
            display: flex;
            flex-direction: column;
            gap: 5px;
          }
          .input-row {
            display: flex;
            gap: 5px;
          }
          input[type="text"] {
            flex: 1;
            padding: 8px;
            background-color: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
            border: 1px solid var(--vscode-input-border);
            border-radius: 2px;
          }
          input[type="text"]:focus {
            outline: 1px solid var(--vscode-focusBorder);
          }
          textarea {
            flex: 1;
            padding: 8px;
            background-color: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
            border: 1px solid var(--vscode-input-border);
            border-radius: 2px;
            resize: vertical;
            min-height: 80px;
            font-family: var(--vscode-font-family);
            font-size: 13px;
          }
          textarea:focus {
            outline: 1px solid var(--vscode-focusBorder);
          }
          input[type="file"] {
            padding: 4px;
            background-color: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
            border: 1px solid var(--vscode-input-border);
            border-radius: 2px;
          }
          .uploaded-files {
            margin: 10px 0;
            padding: 8px;
            background-color: var(--vscode-textBlockQuote-background);
            border-radius: 4px;
          }
          .uploaded-files ul {
            margin: 5px 0 0 0;
            padding-left: 20px;
          }
        </style>
      </head>
      <body>
        <h3>Laravel AI Tools</h3>
        <div class="buttons-container">
          ${buttonsHtml}
        </div>
        
        <div class="chat-container">
          <h4>AI Chat & Code Generation</h4>
          ${uploadedFilesHtml}
          <div class="chat-messages" id="chatMessages">
            ${chatMessagesHtml}
          </div>
          <div class="chat-input">
            <input type="file" id="fileInput" multiple accept=".php,.js,.ts,.json,.md,.txt,.yml,.yaml" />
            <div class="input-row">
              <textarea id="chatInput" placeholder="Ask questions or request code generation... (Ctrl+Enter to send)" rows="4"></textarea>
              <button onclick="sendMessage()">Send</button>
            </div>
          </div>
        </div>
        
        <script>
          const vscode = acquireVsCodeApi();
          
          function runCommand(name) { 
            vscode.postMessage({ command: 'runCommand', name }); 
          }
          
          async function sendMessage() {
            const input = document.getElementById('chatInput');
            const message = input.value.trim();
            if (message) {
              vscode.postMessage({ command: 'sendChatMessage', message });
              input.value = '';
            }
          }
          
          async function copyMessage(index) {
            const messages = document.querySelectorAll('.message-content');
            if (messages[index]) {
              const text = messages[index].textContent || messages[index].innerText;
              try {
                await navigator.clipboard.writeText(text);
                vscode.postMessage({ command: 'copyMessage', message: text });
              } catch (err) {
                console.error('Failed to copy:', err);
              }
            }
          }
          
          document.getElementById('chatInput').addEventListener('keydown', function(e) {
            if (e.key === 'Enter' && e.ctrlKey) {
              sendMessage();
            }
          });
          
          document.getElementById('fileInput').addEventListener('change', async function(e) {
            const files = e.target.files;
            if (files.length > 0) {
              const fileData = [];
              for (let i = 0; i < files.length; i++) {
                const file = files[i];
                const content = await file.text();
                fileData.push({ name: file.name, content });
              }
              vscode.postMessage({ command: 'uploadFiles', files: fileData });
              e.target.value = ''; // Reset file input
            }
          });
          
          // Auto-scroll to bottom
          const chatMessages = document.getElementById('chatMessages');
          chatMessages.scrollTop = chatMessages.scrollHeight;
        </script>
      </body>
      </html>
    `;
  }

  private async handleFileUpload(files: Array<{name: string, content: string}>) {
    this.uploadedFiles = files;
    this.chatHistory.push({
      sender: 'System',
      message: `Uploaded ${files.length} file(s) for context: ${files.map(f => f.name).join(', ')}`,
      timestamp: new Date().toLocaleTimeString()
    });
    this.updateChatUI();
  }

  private async handleCopyMessage(message: string) {
    // Copy is handled in the webview, but we can acknowledge it
    vscode.window.showInformationMessage("Code copied to clipboard!");
  }

  private async handleChatMessage(message: string) {
    // Add user message to history
    this.chatHistory.push({
      sender: 'You',
      message,
      timestamp: new Date().toLocaleTimeString()
    });

    // Update UI
    this.updateChatUI();

    const allProviders = this.pm.getAllProviders();
    const providers = allProviders.filter(provider => (provider as any).apiKey);
    
    if (providers.length === 0) {
      this.chatHistory.push({
        sender: 'System',
        message: 'No AI providers configured. Please set API keys in VSCode settings.',
        timestamp: new Date().toLocaleTimeString()
      });
      this.updateChatUI();
      return;
    }

    // Check if this is a code generation request
    const isCodeRequest = this.isCodeGenerationRequest(message);

    // Build context from uploaded files
    let context = '';
    if (this.uploadedFiles.length > 0) {
      context = '\n\nUploaded files for context:\n' + this.uploadedFiles.map(f => 
        `=== ${f.name} ===\n${f.content}\n`
      ).join('\n');
    }

    // Get current workspace information for code generation
    let projectStructure = '';
    if (isCodeRequest) {
      const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
      if (workspaceFolder) {
        try {
          const files = await vscode.workspace.findFiles('**/*.{php,js,ts,json}', undefined, 50);
          projectStructure = '\n\nProject structure:\n' + files.map(f => f.fsPath.replace(workspaceFolder.uri.fsPath, '')).join('\n');
        } catch (err) {
          // Ignore errors in getting project structure
        }
      }
    }

    for (const provider of providers) {
      try {
        let prompt: string;
        let response: string;

        if (isCodeRequest) {
          const codeType = this.detectCodeType(message);
          prompt = this.buildCodePrompt(message, codeType, context, projectStructure);
          response = await provider.complete(prompt);
          response = this.formatCodeResponse(response, codeType);
        } else {
          prompt = `Please answer this question${context ? ' using the provided context' : ''}: ${message}${context}`;
          response = await provider.complete(prompt);
        }

        this.chatHistory.push({
          sender: provider.name,
          message: response,
          timestamp: new Date().toLocaleTimeString()
        });
      } catch (err: any) {
        this.chatHistory.push({
          sender: provider.name,
          message: `Error: ${err.message}`,
          timestamp: new Date().toLocaleTimeString()
        });
      }
      this.updateChatUI();
    }
  }

  private async handleCodeSubmission(codeRequest: string, codeType: string) {
    // Add user code request to history
    this.chatHistory.push({
      sender: 'You',
      message: `Code Request (${codeType}): ${codeRequest}`,
      timestamp: new Date().toLocaleTimeString()
    });

    // Update UI
    this.updateChatUI();

    const allProviders = this.pm.getAllProviders();
    const providers = allProviders.filter(provider => (provider as any).apiKey);
    
    if (providers.length === 0) {
      this.chatHistory.push({
        sender: 'System',
        message: 'No AI providers configured. Please set API keys in VSCode settings.',
        timestamp: new Date().toLocaleTimeString()
      });
      this.updateChatUI();
      return;
    }

    // Build context from uploaded files
    let context = '';
    if (this.uploadedFiles.length > 0) {
      context = '\n\nProject context from uploaded files:\n' + this.uploadedFiles.map(f => 
        `=== ${f.name} ===\n${f.content}\n`
      ).join('\n');
    }

    // Get current workspace information
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    let projectStructure = '';
    if (workspaceFolder) {
      try {
        const files = await vscode.workspace.findFiles('**/*.{php,js,ts,json}', undefined, 50);
        projectStructure = '\n\nProject structure:\n' + files.map(f => f.fsPath.replace(workspaceFolder.uri.fsPath, '')).join('\n');
      } catch (err) {
        // Ignore errors in getting project structure
      }
    }

    for (const provider of providers) {
      try {
        const prompt = this.buildCodePrompt(codeRequest, codeType, context, projectStructure);
        const response = await provider.complete(prompt);
        
        // Format the response as code
        const formattedCode = this.formatCodeResponse(response, codeType);
        
        this.chatHistory.push({
          sender: provider.name,
          message: formattedCode,
          timestamp: new Date().toLocaleTimeString()
        });
      } catch (err: any) {
        this.chatHistory.push({
          sender: provider.name,
          message: `Error generating code: ${err.message}`,
          timestamp: new Date().toLocaleTimeString()
        });
      }
      this.updateChatUI();
    }
  }

  private isCodeGenerationRequest(message: string): boolean {
    const codeKeywords = [
      'create', 'generate', 'make', 'build', 'write', 'code', 'function', 'class', 'method',
      'controller', 'model', 'migration', 'request', 'resource', 'middleware', 'service',
      'repository', 'blade', 'template', 'component', 'seeder', 'factory', 'config',
      'php', 'javascript', 'typescript', 'laravel'
    ];

    const lowerMessage = message.toLowerCase();
    const hasCodeKeywords = codeKeywords.some(keyword => lowerMessage.includes(keyword));
    
    // Check for imperative language patterns
    const imperativePatterns = [
      /\b(create|generate|make|build|write)\b.*\b(code|class|function|method|controller|model)\b/i,
      /\b(code|implement|add)\b.*\b(for|in|to)\b.*\b(laravel|php)\b/i,
      /\b(how|what|can you)\b.*\b(create|generate|make|build|write)\b/i
    ];

    const hasImperativePattern = imperativePatterns.some(pattern => pattern.test(message));

    return hasCodeKeywords || hasImperativePattern;
  }

  private detectCodeType(message: string): string {
    const lowerMessage = message.toLowerCase();
    
    // Check for specific code types
    if (lowerMessage.includes('controller')) {
      return 'Controller';
    }
    if (lowerMessage.includes('model') && !lowerMessage.includes('factory')) {
      return 'Model';
    }
    if (lowerMessage.includes('migration')) {
      return 'Migration';
    }
    if (lowerMessage.includes('request') || lowerMessage.includes('validation')) {
      return 'Request';
    }
    if (lowerMessage.includes('resource') && lowerMessage.includes('api')) {
      return 'Resource';
    }
    if (lowerMessage.includes('middleware')) {
      return 'Middleware';
    }
    if (lowerMessage.includes('service')) {
      return 'Service';
    }
    if (lowerMessage.includes('repository')) {
      return 'Repository';
    }
    if (lowerMessage.includes('blade') || lowerMessage.includes('template')) {
      return 'Blade Template';
    }
    if (lowerMessage.includes('javascript') || lowerMessage.includes('js')) {
      return 'JavaScript';
    }
    if (lowerMessage.includes('typescript') || lowerMessage.includes('ts')) {
      return 'TypeScript';
    }
    if (lowerMessage.includes('config')) {
      return 'Config';
    }
    if (lowerMessage.includes('seeder')) {
      return 'Seeder';
    }
    if (lowerMessage.includes('factory')) {
      return 'Factory';
    }
    
    // Default to Controller if Laravel-specific
    if (lowerMessage.includes('laravel') || lowerMessage.includes('php')) {
      return 'Controller';
    }
    
    return 'Controller'; // Default fallback
  }

  private buildCodePrompt(request: string, codeType: string, context: string, projectStructure: string): string {
    const basePrompt = `You are an expert Laravel developer. Generate accurate, production-ready ${codeType} code for Laravel.

Requirements:
- Follow Laravel conventions and best practices
- Include proper error handling and validation
- Use modern PHP features and type hints where appropriate
- Add helpful comments for complex logic
- Ensure the code is secure and follows Laravel security guidelines
- Make the code modular and maintainable

${context}${projectStructure}

Code Request: ${request}

Please provide ONLY the complete, working code without any explanations or markdown formatting. The code should be ready to copy and paste directly into a Laravel project.`;

    return basePrompt;
  }

  private formatCodeResponse(response: string, codeType: string): string {
    // Clean up the response
    let code = response.trim();
    
    // Remove markdown code blocks if present
    code = code.replace(/^```[\w]*\n?/gm, '').replace(/```\s*$/gm, '');
    
    // Add file type indicator
    const fileExtension = this.getFileExtension(codeType);
    
    return `// Generated ${codeType} code - ready to copy\n// Save as: filename.${fileExtension}\n\n${code}`;
  }

  private getFileExtension(codeType: string): string {
    const extensions: {[key: string]: string} = {
      'Controller': 'php',
      'Model': 'php',
      'Migration': 'php',
      'Request': 'php',
      'Resource': 'php',
      'Middleware': 'php',
      'Service': 'php',
      'Repository': 'php',
      'Blade Template': 'blade.php',
      'JavaScript': 'js',
      'TypeScript': 'ts',
      'Config': 'php',
      'Seeder': 'php',
      'Factory': 'php'
    };
    return extensions[codeType] || 'php';
  }

  private updateChatUI() {
    if (this._view) {
      this._view.webview.html = this.getHtmlForWebview(this._view.webview);
    }
  }

  private async handleCommand(name: string) {
    // The sidebar should not trigger certain actions directly.
    // In particular, prevent the sidebar from invoking the Test AI Providers command.
    if (name === 'testProviders') {
      // Inform the user if this action is attempted from the sidebar (the action was removed).
      vscode.window.showInformationMessage('The "Test AI Providers" action is not available from the sidebar. Use the Command Palette if needed.');
      return;
    }

    if (!(await isLaravelWorkspace())) {
      vscode.window.showErrorMessage("Not a Laravel workspace.");
      return;
    }

    const provider = await this.pm.getDefaultProvider();
    if (!provider) {
      vscode.window.showErrorMessage("No AI provider configured.");
      return;
    }

    try {
      await vscode.commands.executeCommand(`lae.${name}`);
    } catch (err: any) {
      vscode.window.showErrorMessage(
        "AI error: " + (err.message || String(err))
      );
    }
  }
}